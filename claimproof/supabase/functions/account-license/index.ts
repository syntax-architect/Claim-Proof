// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Authenticated Customer Account License Edge Function
// Deployed with verify_jwt = true in supabase/config.toml.
// All table access uses service_role behind strict auth + ownership checks.
// ═══════════════════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  BASE_SECURITY_HEADERS,
  BoundedSlidingWindowRateLimiter,
  checkDistributedRateLimit,
  hashRateLimitKey
} from '../_shared/security.ts';
import {
  canRebindDeviceRow,
  handleAccountLicenseRequest,
  type AccountDeviceRow,
  type AccountLicenseDbAdapter,
  type AccountLicenseRow,
  type CustomerRow
} from './pure.ts';

const USER_RATE_LIMIT_MAX = 60;
const USER_RATE_LIMIT_WINDOW_SEC = 3600;
const userFallbackLimiter = new BoundedSlidingWindowRateLimiter(
  USER_RATE_LIMIT_MAX,
  USER_RATE_LIMIT_WINDOW_SEC * 1000
);

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
    const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    if (!supabaseUrl || !serviceRoleKey) {
      console.error(
        '[account-license] Missing required Supabase env vars: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY'
      );
      return new Response(JSON.stringify({ ok: false, error: 'Server misconfigured' }), {
        status: 500,
        headers: { ...BASE_SECURITY_HEADERS, 'Content-Type': 'application/json' }
      });
    }
    const allowedOriginsCsv = Deno.env.get('APP_ALLOWED_ORIGINS') ?? '';
    const allowLocalhost =
      (Deno.env.get('ALLOW_LOCALHOST_CORS') ?? '').trim().toLowerCase() === 'true';

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const db: AccountLicenseDbAdapter = {
      async findCustomerByAuthUserId(authUserId) {
        const { data, error } = await supabase
          .from('cp_customers')
          .select('id, email, auth_user_id, status')
          .eq('auth_user_id', authUserId)
          .maybeSingle();
        if (error) throw error;
        return (data as CustomerRow | null) ?? null;
      },

      async findCustomerByEmail(email) {
        const escaped = email.replace(/[\\%_]/g, '\\$&');
        const { data, error } = await supabase
          .from('cp_customers')
          .select('id, email, auth_user_id, status')
          .ilike('email', escaped)
          .maybeSingle();
        if (error) throw error;
        return (data as CustomerRow | null) ?? null;
      },

      async linkCustomerAuthUser(customerId, authUserId) {
        const { error } = await supabase
          .from('cp_customers')
          .update({ auth_user_id: authUserId })
          .eq('id', customerId)
          .is('auth_user_id', null);
        if (error) throw error;
      },

      async listCustomerLicenses({ customerId, ownerId }) {
        const { data, error } = await supabase
          .from('cp_licenses')
          .select('id, customer_id, owner, jti, plan, status, seats, max_seats, expires_at, token, issued_at')
          .or(`customer_id.eq.${customerId},owner.eq.${ownerId}`)
          .order('issued_at', { ascending: false });
        if (error) throw error;
        return (data ?? []) as AccountLicenseRow[];
      },

      async isJtiRevoked(jti) {
        const { data, error } = await supabase
          .from('cp_revocations')
          .select('jti')
          .eq('jti', jti)
          .maybeSingle();
        if (error) throw error;
        return Boolean(data);
      },

      async listActiveDevicesByJti(jti) {
        const { data, error } = await supabase
          .from('cp_devices')
          .select('id, license_jti, owner, fingerprint_sha, fingerprint_hash, label, created_at, last_seen_at, revoked_at')
          .eq('license_jti', jti)
          .is('revoked_at', null)
          .order('created_at', { ascending: true });
        if (error) throw error;
        return (data ?? []) as AccountDeviceRow[];
      },

      async upsertDevice({ jti, owner, fingerprintHash, label, nowIso, allowedJtis = [] }) {
        // Allow rebinding on same-account upgrades/renewals (same owner or same customer's license
        // before owner was linked). Block ONLY when actively bound to a different account or
        // another customer's active license.
        const { data: existingDev, error: devLookupErr } = await supabase
          .from('cp_devices')
          .select('id, license_jti, owner, revoked_at')
          .eq('fingerprint_sha', fingerprintHash)
          .maybeSingle();
        if (devLookupErr) throw devLookupErr;

        let existingLicenseIsInactive = false;
        if (
          existingDev &&
          !existingDev.revoked_at &&
          !existingDev.owner &&
          existingDev.license_jti &&
          existingDev.license_jti !== jti &&
          !allowedJtis.includes(existingDev.license_jti)
        ) {
          const { data: revRow, error: revErr } = await supabase
            .from('cp_revocations')
            .select('jti')
            .eq('jti', existingDev.license_jti)
            .maybeSingle();
          if (revErr) throw revErr;

          if (revRow) {
            existingLicenseIsInactive = true;
          } else {
            const { data: oldLic, error: oldLicErr } = await supabase
              .from('cp_licenses')
              .select('status, expires_at')
              .eq('jti', existingDev.license_jti)
              .maybeSingle();
            if (oldLicErr) throw oldLicErr;
            if (
              !oldLic ||
              oldLic.status !== 'active' ||
              (oldLic.expires_at && Date.parse(oldLic.expires_at) <= Date.parse(nowIso))
            ) {
              existingLicenseIsInactive = true;
            }
          }
        }

        if (
          !canRebindDeviceRow({
            existing: existingDev,
            targetJti: jti,
            targetOwner: owner,
            ownedJtis: allowedJtis,
            existingLicenseIsInactive
          })
        ) {
          const conflictErr = new Error('Device fingerprint bound to another active account') as Error & {
            code?: string;
          };
          conflictErr.code = 'DEVICE_BOUND_OTHER_ACCOUNT';
          throw conflictErr;
        }

        const { data, error } = await supabase
          .from('cp_devices')
          .upsert(
            {
              fingerprint_sha: fingerprintHash,
              fingerprint_hash: fingerprintHash,
              license_jti: jti,
              owner,
              label,
              last_seen_at: nowIso,
              revoked_at: null
            },
            { onConflict: 'fingerprint_sha' }
          )
          .select('id, license_jti, owner, fingerprint_sha, fingerprint_hash, label, created_at, last_seen_at, revoked_at')
          .single();
        if (error) throw error;
        return data as AccountDeviceRow;
      },

      async getDeviceById(deviceId) {
        const { data, error } = await supabase
          .from('cp_devices')
          .select('id, license_jti, owner, fingerprint_sha, fingerprint_hash, label, created_at, last_seen_at, revoked_at')
          .eq('id', deviceId)
          .maybeSingle();
        if (error) throw error;
        return (data as AccountDeviceRow | null) ?? null;
      },

      async revokeDeviceById(deviceId, nowIso) {
        const { error } = await supabase
          .from('cp_devices')
          .update({ revoked_at: nowIso })
          .eq('id', deviceId);
        if (error) throw error;
      },

      async insertAuditLog(entry) {
        const { error } = await supabase.from('cp_license_audit_log').insert({
          license_id: entry.license_id ?? null,
          jti: entry.jti ?? null,
          event_type: entry.event_type,
          action: entry.action,
          details: entry.details ?? {}
        });
        if (error) throw error;
      }
    };

    return await handleAccountLicenseRequest(req, {
      allowedOriginsCsv,
      allowLocalhost,
      verifyAuthUser: async (bearerToken) => {
        const { data, error } = await supabase.auth.getUser(bearerToken);
        if (error || !data?.user) return null;
        return {
          id: data.user.id,
          email: data.user.email,
          email_confirmed_at: data.user.email_confirmed_at ?? null
        };
      },
      db,
      checkRateLimit: async (userId, nowMs) => {
        const hashedKey = await hashRateLimitKey('acct_lic_uid', userId);
        return checkDistributedRateLimit(supabase, {
          hashedKey,
          maxRequests: USER_RATE_LIMIT_MAX,
          windowSeconds: USER_RATE_LIMIT_WINDOW_SEC,
          fallbackLimiter: userFallbackLimiter,
          nowMs
        });
      }
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    console.error(`[account-license] Error: ${message}`);
    return new Response(JSON.stringify({ ok: false, error: 'Internal server error' }), {
      status: 500,
      headers: {
        ...BASE_SECURITY_HEADERS,
        'Content-Type': 'application/json'
      }
    });
  }
});
