// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Razorpay webhook → license, revocation & audit management
// (Supabase Edge Function)
// ═══════════════════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  BASE_SECURITY_HEADERS,
  BoundedSlidingWindowRateLimiter,
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  extractClientIp,
  hashRateLimitKey
} from '../_shared/security.ts';
import { sendEmailViaResend } from '../_shared/emailTemplates.ts';
import {
  MAX_WEBHOOK_BODY_BYTES,
  processRazorpayWebhook,
  sendLicenseEmailViaResend,
  type WebhookDatabaseAdapter
} from './pure.ts';

const WEBHOOK_RATE_LIMIT_MAX = 120;
const WEBHOOK_RATE_LIMIT_WINDOW_SEC = 60;
const webhookFallbackLimiter = new BoundedSlidingWindowRateLimiter(
  WEBHOOK_RATE_LIMIT_MAX,
  WEBHOOK_RATE_LIMIT_WINDOW_SEC * 1000
);

const json = (body: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      ...extraHeaders,
      'Content-Type': 'application/json'
    }
  });

Deno.serve(async (req: Request): Promise<Response> => {
  // Server-to-server webhook endpoint: only POST is accepted (no wildcard CORS)
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

  const declaredLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_BODY_BYTES) {
    return json({ ok: false, error: 'Payload too large' }, 413);
  }

  let eventId = 'unknown';
  try {
    const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    if (!supabaseUrl || !serviceRoleKey) {
      console.error(
        '[razorpay-webhook] Missing required Supabase env vars: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY'
      );
      return json({ ok: false, error: 'Server misconfigured' }, 500);
    }
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Distributed burst rate limit per hashed IP BEFORE reading 256 KB body
    const ipKey = await hashRateLimitKey('rzp_wh_ip', extractClientIp(req));
    const rl = await checkDistributedRateLimit(supabase, {
      hashedKey: ipKey,
      maxRequests: WEBHOOK_RATE_LIMIT_MAX,
      windowSeconds: WEBHOOK_RATE_LIMIT_WINDOW_SEC,
      fallbackLimiter: webhookFallbackLimiter
    });
    const rlHeaders = buildRateLimitHeaders(rl);
    if (!rl.allowed) {
      return json({ ok: false, error: 'Too many requests' }, 429, rlHeaders);
    }

    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_WEBHOOK_BODY_BYTES) {
      return json({ ok: false, error: 'Payload too large' }, 413, rlHeaders);
    }

    const signature = req.headers.get('x-razorpay-signature') ?? '';
    const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? '';
    if (!signature || !secret) {
      return json({ ok: false, error: 'Unauthorized' }, 401, rlHeaders);
    }

    const dbAdapter: WebhookDatabaseAdapter = {
      async isEventProcessed(id: string): Promise<boolean> {
        const { data, error } = await supabase
          .from('cp_webhook_events')
          .select('event_id')
          .eq('event_id', id)
          .maybeSingle();
        if (error) throw error;
        return Boolean(data);
      },

      async isUtrProcessed(utrReference: string): Promise<boolean> {
        const { data, error } = await supabase
          .from('cp_payments')
          .select('razorpay_payment_id')
          .eq('utr_reference', utrReference)
          .maybeSingle();
        if (error) throw error;
        return Boolean(data);
      },

      async recordEvent(id, eventType, payload, meta): Promise<boolean> {
        const { error } = await supabase.from('cp_webhook_events').insert({
          event_id: id,
          event_type: eventType,
          payload,
          alert_reason: meta?.alertReason ?? null,
          event_created_at: meta?.eventCreatedAt ?? null
        });
        if (error) {
          if (error.code === '23505' || error.message?.includes('duplicate key')) {
            return false;
          }
          throw error;
        }
        return true;
      },

      async releaseEvent(id: string): Promise<void> {
        const { error } = await supabase.from('cp_webhook_events').delete().eq('event_id', id);
        if (error) {
          console.warn('[webhook] Failed to release event claim:', error.message);
        }
      },

      async flagEventAlert(id: string, alertReason: string): Promise<void> {
        const { error } = await supabase
          .from('cp_webhook_events')
          .update({ alert_reason: alertReason })
          .eq('event_id', id);
        if (error) throw error;
      },

      async getManualSalesCount(): Promise<number> {
        const { count, error } = await supabase
          .from('cp_licenses')
          .select('*', { count: 'exact', head: true })
          .is('subscription_id', null)
          .eq('status', 'active');
        if (error) {
          console.error('[webhook] Could not count manual sales (failing closed):', error.message);
          throw error;
        }
        return count ?? 0;
      },

      async upsertDevice(fingerprint: string, label?: string) {
        const { data, error } = await supabase
          .from('cp_devices')
          .upsert(
            {
              fingerprint_sha: fingerprint,
              label: label ?? null,
              last_seen_at: new Date().toISOString()
            },
            { onConflict: 'fingerprint_sha' }
          )
          .select()
          .single();
        if (error) throw error;
        return data;
      },

      async upsertCustomer({ email, phone, business_name }) {
        const { data: existing, error: findErr } = await supabase
          .from('cp_customers')
          .select('id, auth_user_id, phone, business_name')
          .eq('email', email)
          .maybeSingle();
        if (findErr) throw findErr;
        if (existing) {
          const patch: Record<string, unknown> = {};
          if (phone && !existing.phone) patch.phone = phone;
          if (business_name && !existing.business_name) patch.business_name = business_name;
          if (Object.keys(patch).length > 0) {
            const { error: updErr } = await supabase
              .from('cp_customers')
              .update(patch)
              .eq('id', existing.id);
            if (updErr) console.warn('[webhook] Customer patch failed:', updErr.message);
          }
          return {
            id: existing.id as string,
            auth_user_id: (existing.auth_user_id as string | null) ?? null
          };
        }
        const { data, error } = await supabase
          .from('cp_customers')
          .insert({
            email,
            phone: phone ?? null,
            business_name: business_name ?? null,
            status: 'active'
          })
          .select('id, auth_user_id')
          .single();
        if (error) {
          if (error.code === '23505' || error.message?.includes('duplicate key')) {
            const { data: raced, error: reFindErr } = await supabase
              .from('cp_customers')
              .select('id, auth_user_id')
              .eq('email', email)
              .single();
            if (reFindErr) throw reFindErr;
            return raced as { id: string; auth_user_id?: string | null };
          }
          throw error;
        }
        return data as { id: string; auth_user_id?: string | null };
      },

      async upsertLicense(license) {
        if (license.subscription_id) {
          const { data, error } = await supabase
            .from('cp_licenses')
            .upsert(license, { onConflict: 'subscription_id' })
            .select()
            .single();
          if (error) throw error;
          return data;
        }
        const { data, error } = await supabase
          .from('cp_licenses')
          .insert(license)
          .select()
          .single();
        if (error) throw error;
        return data;
      },

      async getLicenseBySubscriptionId(subId: string) {
        const { data, error } = await supabase
          .from('cp_licenses')
          .select('*')
          .eq('subscription_id', subId)
          .maybeSingle();
        if (error) throw error;
        return data;
      },

      async getLicenseByPaymentId(paymentId: string) {
        const { data, error } = await supabase
          .from('cp_licenses')
          .select('*')
          .eq('razorpay_payment_id', paymentId)
          .maybeSingle();
        if (error) throw error;
        return data;
      },

      async updateLicense(id: string, updates: Record<string, unknown>) {
        const { error } = await supabase.from('cp_licenses').update(updates).eq('id', id);
        if (error) throw error;
      },

      async revokeLicenseByPaymentId(paymentId: string, reason?: string) {
        const { error } = await supabase
          .from('cp_licenses')
          .update({
            status: 'revoked',
            revoked_at: new Date().toISOString(),
            revocation_reason: reason ?? 'Refund processed'
          })
          .eq('razorpay_payment_id', paymentId);
        if (error) throw error;
      },

      async recordRevocation(entry) {
        const { error } = await supabase.from('cp_revocations').upsert(
          {
            jti: entry.jti,
            license_id: entry.license_id ?? null,
            razorpay_payment_id: entry.razorpay_payment_id ?? null,
            reason: entry.reason,
            source_event: entry.source_event,
            revoked_by: 'razorpay-webhook',
            revoked_at: new Date().toISOString()
          },
          { onConflict: 'jti' }
        );
        if (error) throw error;
      },

      async recordAudit(entry) {
        const { error } = await supabase.from('cp_license_audit_log').insert({
          license_id: entry.license_id ?? null,
          jti: entry.jti ?? null,
          razorpay_payment_id: entry.razorpay_payment_id ?? null,
          event_id: entry.event_id ?? null,
          event_type: entry.event_type,
          action: entry.action,
          previous_status: entry.previous_status ?? null,
          new_status: entry.new_status ?? null,
          details: entry.details ?? {}
        });
        if (error) throw error;
      },

      async recordPayment(payment) {
        const { error } = await supabase.from('cp_payments').upsert({
          razorpay_payment_id: payment.razorpay_payment_id,
          razorpay_order_id: payment.razorpay_order_id ?? null,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          plan: payment.plan,
          error_code: payment.error_code ?? null,
          error_description: payment.error_description ?? null,
          license_id: payment.license_id,
          subscription_id: payment.subscription_id,
          utr_reference: payment.utr_reference ?? null,
          notes: payment.notes ?? {}
        });
        if (error) throw error;
      }
    };

    let privateJwk: JsonWebKey | undefined;
    const keyB64 = (Deno.env.get('LICENSE_SIGNING_KEY_JWK_B64') ?? '').trim();
    if (keyB64) {
      try {
        privateJwk = JSON.parse(atob(keyB64)) as JsonWebKey;
      } catch {
        console.error('[razorpay-webhook] LICENSE_SIGNING_KEY_JWK_B64 is present but failed to decode as valid JWK JSON');
      }
    } else {
      console.error('[razorpay-webhook] LICENSE_SIGNING_KEY_JWK_B64 is not configured');
    }

    const kid =
      (Deno.env.get('LICENSE_JWT_KID') ?? Deno.env.get('LICENSE_SIGNING_KEY_KID') ?? '').trim() ||
      'cp-dev-1';
    const headerEventId = req.headers.get('x-razorpay-event-id')?.trim();
    if (headerEventId) {
      eventId = headerEventId;
    } else {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
      eventId = `sha256-${Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')}`;
    }

    const resendApiKey = (Deno.env.get('RESEND_API_KEY') ?? '').trim();
    const licenseFromEmail =
      (Deno.env.get('LICENSE_FROM_EMAIL') ?? '').trim() || 'licenses@saboot.in';
    const adminAlertEmail = (Deno.env.get('ADMIN_ALERT_EMAIL') ?? '').trim() || undefined;

    const lookupCustomerEmail = async (licenseId: string): Promise<string | null> => {
      try {
        const { data: licRow, error: licErr } = await supabase
          .from('cp_licenses')
          .select('customer_id')
          .eq('id', licenseId)
          .maybeSingle();
        if (licErr || !licRow?.customer_id) return null;
        const { data: custRow, error: custErr } = await supabase
          .from('cp_customers')
          .select('email')
          .eq('id', licRow.customer_id)
          .maybeSingle();
        if (custErr || !custRow?.email) return null;
        return String(custRow.email);
      } catch {
        return null;
      }
    };

    const result = await processRazorpayWebhook(raw, signature, secret, dbAdapter, {
      signingKey: privateJwk,
      kid,
      eventIdHeader: eventId,
      requireSigningKey: true,
      adminAlertEmail,
      lookupCustomerEmail,
      sendLicenseEmail: resendApiKey
        ? (payload) =>
            sendLicenseEmailViaResend({
              apiKey: resendApiKey,
              fromEmail: licenseFromEmail,
              payload
            })
        : undefined,
      sendTransactionalEmail: resendApiKey
        ? (payload) =>
            sendEmailViaResend({
              apiKey: resendApiKey,
              fromEmail: licenseFromEmail,
              to: payload.to,
              subject: payload.subject,
              html: payload.html,
              text: payload.text,
              redactValues: payload.redactValues
            })
        : undefined
    });

    // Never expose internal alert diagnostic strings to unauthenticated callers
    const publicBody = result.ok
      ? {
          ok: true,
          deduped: result.deduped,
          ignoredOutOfOrder: result.ignoredOutOfOrder,
          revoked: result.revoked,
          licenseStatus: result.licenseStatus
        }
      : { ok: false, error: result.status === 401 ? 'Unauthorized' : 'Request rejected' };

    return json(publicBody, result.status);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    console.error(`[razorpay-webhook] Error processing event ${eventId}: ${message}`);
    return json({ ok: false, error: 'Internal server error' }, 500);
  }
});
