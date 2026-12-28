// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Hardened Admin Control Plane Edge Function
//
// Security layers enforced BEFORE any DB access:
//   1. Supabase Gateway `verify_jwt = true` (supabase/config.toml)
//   2. Strict CORS allowlist via ADMIN_ORIGIN (NEVER wildcard `*`)
//   3. Verified JWT via `supabase.auth.getUser(token)`
//   4. `user.app_metadata.role === 'super_admin'` AND `ADMIN_ALLOWED_EMAILS`
//   5. Mandatory MFA assurance level `jwt.aal === 'aal2'`
//   6. Per-admin sliding-window rate limiter + no-store / nosniff headers
//   7. Every mutation writes an immutable row to `cp_admin_audit_logs`
// ═══════════════════════════════════════════════════════════════════════

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  BoundedSlidingWindowRateLimiter,
  checkDistributedRateLimit,
  hashRateLimitKey
} from '../_shared/security.ts';
import {
  handleAdminApiRequest,
  SlidingWindowRateLimiter,
  type AdminDbAdapter,
  type AuditLogInput,
  type AuditLogRow,
  type CustomerRow,
  type DeviceRow,
  type LicenseRow,
  type PaymentRow,
  type RevocationRow,
  type SystemFlagRow,
  type WebhookEventRow
} from './pure.ts';

const rateLimiter = new SlidingWindowRateLimiter(60, 60_000);
const adminFallbackLimiter = new BoundedSlidingWindowRateLimiter(60, 60_000);
const adminAuthFailFallbackLimiter = new BoundedSlidingWindowRateLimiter(5, 15 * 60_000);

function decodeSigningKeyJwk(): JsonWebKey | null {
  const b64 = (Deno.env.get('LICENSE_SIGNING_KEY_JWK_B64') ?? '').trim();
  if (!b64) return null;
  try {
    return JSON.parse(atob(b64)) as JsonWebKey;
  } catch {
    console.error('[admin-api] LICENSE_SIGNING_KEY_JWK_B64 failed to decode as valid JWK JSON');
    return null;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      '[admin-api] Missing required Supabase env vars: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY'
    );
    return new Response(JSON.stringify({ ok: false, error: 'Server misconfigured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
  const allowedOrigin = Deno.env.get('ADMIN_ORIGIN') ?? '';
  const allowedEmails = (Deno.env.get('ADMIN_ALLOWED_EMAILS') ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
  const kid =
    (Deno.env.get('LICENSE_JWT_KID') ?? Deno.env.get('LICENSE_SIGNING_KEY_KID') ?? '').trim() ||
    'cp-dev-1';
  const requireCfAccess =
    (Deno.env.get('REQUIRE_CF_ACCESS') ?? '').trim().toLowerCase() === 'true';
  const cfAccessAud = (Deno.env.get('CF_ACCESS_AUD') ?? '').trim();
  const cfAccessTeamDomain = (Deno.env.get('CF_ACCESS_TEAM_DOMAIN') ?? '').trim();

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const dbAdapter: AdminDbAdapter = {
    async listCustomers({ search, status, limit = 25, offset = 0 }) {
      let query = supabase
        .from('cp_customers')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (status) query = query.eq('status', status);
      if (search && search.trim()) {
        const q = search.trim().replace(/[%,()]/g, '');
        query = query.or(
          `email.ilike.%${q}%,phone.ilike.%${q}%,business_name.ilike.%${q}%`
        );
      }

      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) throw error;
      return {
        customers: (data ?? []) as CustomerRow[],
        total: count ?? 0
      };
    },

    async createCustomer(row) {
      const { data, error } = await supabase
        .from('cp_customers')
        .insert({
          email: row.email,
          business_name: row.business_name ?? null,
          phone: row.phone ?? null,
          notes: row.notes ?? null,
          status: row.status ?? 'active'
        })
        .select('*')
        .single();
      if (error) throw error;
      return data as CustomerRow;
    },

    async getCustomerById(id: string) {
      const { data: customer, error: cErr } = await supabase
        .from('cp_customers')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (cErr) throw cErr;
      if (!customer) return null;

      const { data: licenses, error: lErr } = await supabase
        .from('cp_licenses')
        .select('*')
        .eq('customer_id', id)
        .order('issued_at', { ascending: false });
      if (lErr) throw lErr;

      const licenseList = (licenses ?? []) as LicenseRow[];
      const jtis = licenseList.map((l) => l.jti).filter(Boolean);
      const licIds = licenseList.map((l) => l.id).filter(Boolean);
      const paymentIds = licenseList
        .map((l) => l.razorpay_payment_id)
        .filter((id): id is string => Boolean(id));

      const [devicesRes, paymentsRes, webhooksRes] = await Promise.all([
        jtis.length > 0
          ? supabase.from('cp_devices').select('*').in('license_jti', jtis)
          : Promise.resolve({ data: [], error: null }),
        licIds.length > 0
          ? supabase
              .from('cp_payments')
              .select('*')
              .in('license_id', licIds)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        paymentIds.length > 0
          ? supabase
              .from('cp_webhook_events')
              .select('*')
              .in('payload->payload->payment->entity->>id', paymentIds)
              .order('processed_at', { ascending: false })
              .limit(20)
          : Promise.resolve({ data: [], error: null })
      ]);

      if (devicesRes.error) throw devicesRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (webhooksRes.error) throw webhooksRes.error;

      return {
        customer: customer as CustomerRow,
        licenses: licenseList,
        devices: (devicesRes.data ?? []) as DeviceRow[],
        payments: (paymentsRes.data ?? []) as PaymentRow[],
        webhooks: (webhooksRes.data ?? []) as WebhookEventRow[]
      };
    },

    async listLicenses(filters) {
      let query = supabase
        .from('cp_licenses')
        .select('*')
        .order('issued_at', { ascending: false });
      if (filters?.status) query = query.eq('status', filters.status);
      if (filters?.limit) query = query.limit(filters.limit);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as LicenseRow[];
    },

    async getLicenseByJti(jti: string) {
      const { data, error } = await supabase
        .from('cp_licenses')
        .select('*')
        .eq('jti', jti)
        .maybeSingle();
      if (error) throw error;
      return (data as LicenseRow | null) ?? null;
    },

    async createLicense(row) {
      const { data, error } = await supabase
        .from('cp_licenses')
        .insert(row)
        .select('*')
        .single();
      if (error) throw error;
      return data as LicenseRow;
    },

    async updateLicenseByJti(jti, updates) {
      const { data, error } = await supabase
        .from('cp_licenses')
        .update(updates)
        .eq('jti', jti)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return (data as LicenseRow | null) ?? null;
    },

    async upsertRevocation(row: RevocationRow) {
      const { data, error } = await supabase
        .from('cp_revocations')
        .upsert(row, { onConflict: 'jti' })
        .select('*')
        .single();
      if (error) throw error;
      return data as RevocationRow;
    },

    async deleteRevocation(jti: string) {
      const { data, error } = await supabase
        .from('cp_revocations')
        .delete()
        .eq('jti', jti)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return (data as RevocationRow | null) ?? null;
    },

    async listRevocations() {
      const { data, error } = await supabase
        .from('cp_revocations')
        .select('*')
        .order('revoked_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as RevocationRow[];
    },

    async getDeviceById(id: string) {
      const { data, error } = await supabase
        .from('cp_devices')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return (data as DeviceRow | null) ?? null;
    },

    async deleteDeviceById(id: string) {
      const { data, error } = await supabase
        .from('cp_devices')
        .delete()
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return (data as DeviceRow | null) ?? null;
    },

    async listWebhooks({ limit = 25, offset = 0, eventType } = {}) {
      let query = supabase
        .from('cp_webhook_events')
        .select('*', { count: 'exact' })
        .order('processed_at', { ascending: false });
      if (eventType) query = query.eq('event_type', eventType);
      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) throw error;
      return { webhooks: (data ?? []) as WebhookEventRow[], total: count ?? 0 };
    },

    async getWebhookById(eventId: string) {
      const { data, error } = await supabase
        .from('cp_webhook_events')
        .select('*')
        .eq('event_id', eventId)
        .maybeSingle();
      if (error) throw error;
      return (data as WebhookEventRow | null) ?? null;
    },

    async updateWebhookPayload(eventId: string, payload: Record<string, unknown>) {
      const { data, error } = await supabase
        .from('cp_webhook_events')
        .update({ payload })
        .eq('event_id', eventId)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return (data as WebhookEventRow | null) ?? null;
    },

    async insertAuditLog(entry: AuditLogInput) {
      const { data, error } = await supabase
        .from('cp_admin_audit_logs')
        .insert(entry)
        .select('*')
        .single();
      if (error) throw error;
      return data as AuditLogRow;
    },

    async listAuditLogs({ action, targetId, limit = 25, offset = 0 } = {}) {
      let query = supabase
        .from('cp_admin_audit_logs')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false });
      if (action) query = query.eq('action', action);
      if (targetId) query = query.eq('target_id', targetId);
      const { data, count, error } = await query.range(offset, offset + limit - 1);
      if (error) throw error;
      return { logs: (data ?? []) as AuditLogRow[], total: count ?? 0 };
    },

    async listPayments({ sinceIso, limit = 2000 } = {}) {
      let query = supabase
        .from('cp_payments')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (sinceIso) query = query.gte('created_at', sinceIso);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as PaymentRow[];
    },

    async listDevices({ jtis, limit = 5000 } = {}) {
      let query = supabase
        .from('cp_devices')
        .select('*')
        .order('last_seen_at', { ascending: false })
        .limit(limit);
      if (jtis && jtis.length > 0) query = query.in('license_jti', jtis);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as DeviceRow[];
    },

    async listSystemFlags() {
      const { data, error } = await supabase
        .from('cp_system_flags')
        .select('*')
        .order('key', { ascending: true });
      if (error) throw error;
      return (data ?? []) as SystemFlagRow[];
    },

    async upsertSystemFlag(row: SystemFlagRow) {
      const { data, error } = await supabase
        .from('cp_system_flags')
        .upsert(row, { onConflict: 'key' })
        .select('*')
        .single();
      if (error) throw error;
      return data as SystemFlagRow;
    }
  };

  return handleAdminApiRequest(req, {
    allowedOrigin,
    allowedEmails,
    verifyAuthUser: async (token: string) => {
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data?.user) return null;
      return {
        id: data.user.id,
        email: data.user.email,
        app_metadata: (data.user.app_metadata ?? {}) as Record<string, unknown>
      };
    },
    db: dbAdapter,
    signingKeyJwk: decodeSigningKeyJwk(),
    kid,
    requireCfAccess,
    cfAccessAud,
    cfAccessTeamDomain,
    rateLimiter,
    checkRateLimit: async (adminUserId: string, nowMs: number) => {
      const hashedKey = await hashRateLimitKey('admin_uid', adminUserId);
      return checkDistributedRateLimit(supabase, {
        hashedKey,
        maxRequests: 60,
        windowSeconds: 60,
        fallbackLimiter: adminFallbackLimiter,
        nowMs
      });
    },
    checkAuthFailureRateLimit: async (ipHash: string, nowMs: number) => {
      const hashedKey = await hashRateLimitKey('admin_auth_fail', ipHash);
      return checkDistributedRateLimit(supabase, {
        hashedKey,
        maxRequests: 5,
        windowSeconds: 900,
        fallbackLimiter: adminAuthFailFallbackLimiter,
        nowMs
      });
    }
  });
});
