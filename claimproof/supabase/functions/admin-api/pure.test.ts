import { beforeAll, describe, expect, it } from 'vitest';
import {
  clearCfAccessJwksCache,
  computeMrrArrPaise,
  computeRevenueTrend30dIst,
  handleAdminApiRequest,
  PLAN_PRICING_PAISE,
  resolveCorsHeaders,
  SlidingWindowRateLimiter,
  type AdminDbAdapter,
  type AuditLogInput,
  type AuditLogRow,
  type AuthUserLike,
  type CustomerRow,
  type DeviceRow,
  type LicenseRow,
  type PaymentRow,
  type RevocationRow,
  type SystemFlagRow,
  type WebhookEventRow
} from './pure';

const ALLOWED_ORIGIN = 'https://admin.saboot.in';
const ALLOWED_EMAIL = 'founder@saboot.in';

function makeFakeJwt(payload: Record<string, unknown>): string {
  const enc = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.fakesig`;
}

function createInMemoryDb(): {
  adapter: AdminDbAdapter;
  auditLogs: AuditLogRow[];
  revocations: Map<string, RevocationRow>;
  licenses: Map<string, LicenseRow>;
  devices: Map<string, DeviceRow>;
  payments: PaymentRow[];
  systemFlags: Map<string, SystemFlagRow>;
} {
  const customers: CustomerRow[] = [
    {
      id: 'cust-1',
      email: 'seller@example.in',
      phone: '9876543210',
      business_name: 'Kala Fabrics',
      status: 'active',
      created_at: '2026-12-01T00:00:00.000Z'
    }
  ];
  const licenses = new Map<string, LicenseRow>();
  const devices = new Map<string, DeviceRow>([
    [
      'dev-1',
      {
        id: 'dev-1',
        license_jti: 'jti-existing',
        fingerprint_hash: 'fp_abc123',
        label: 'Packing Table 1'
      }
    ]
  ]);
  const revocations = new Map<string, RevocationRow>();
  const webhooks = new Map<string, WebhookEventRow>([
    [
      'evt_1',
      {
        event_id: 'evt_1',
        event_type: 'payment.failed',
        payload: { status: 'failed', amount: 59900 },
        processed_at: '2026-12-20T00:00:00.000Z'
      }
    ]
  ]);
  const auditLogs: AuditLogRow[] = [];
  const payments: PaymentRow[] = [];
  const systemFlags = new Map<string, SystemFlagRow>();

  licenses.set('jti-existing', {
    id: 'lic-1',
    customer_id: 'cust-1',
    jti: 'jti-existing',
    plan: 'starter',
    billing_cycle: 'monthly',
    status: 'active',
    seats: 1,
    max_seats: 1,
    issued_at: '2026-12-01T00:00:00.000Z',
    expires_at: '2026-12-30T00:00:00.000Z'
  });

  const adapter: AdminDbAdapter = {
    async listCustomers({ search, limit = 25, offset = 0 }) {
      const q = (search ?? '').toLowerCase();
      const filtered = customers.filter(
        (c) =>
          !q ||
          c.email.toLowerCase().includes(q) ||
          (c.business_name ?? '').toLowerCase().includes(q) ||
          (c.phone ?? '').includes(q)
      );
      return { customers: filtered.slice(offset, offset + limit), total: filtered.length };
    },
    async getCustomerById(id) {
      const customer = customers.find((c) => c.id === id);
      if (!customer) return null;
      return {
        customer,
        licenses: Array.from(licenses.values()).filter((l) => l.customer_id === id),
        devices: Array.from(devices.values()),
        payments: [],
        webhooks: Array.from(webhooks.values())
      };
    },
    async listLicenses() {
      return Array.from(licenses.values());
    },
    async getLicenseByJti(jti) {
      return licenses.get(jti) ?? null;
    },
    async createLicense(row) {
      const created: LicenseRow = {
        id: `lic_${licenses.size + 1}`,
        issued_at: new Date().toISOString(),
        expires_at: null,
        ...row
      };
      licenses.set(created.jti, created);
      return created;
    },
    async updateLicenseByJti(jti, updates) {
      const existing = licenses.get(jti);
      if (!existing) return null;
      const merged = { ...existing, ...updates };
      licenses.set(jti, merged);
      return merged;
    },
    async upsertRevocation(row) {
      revocations.set(row.jti, row);
      return row;
    },
    async deleteRevocation(jti) {
      const existing = revocations.get(jti) ?? null;
      revocations.delete(jti);
      return existing;
    },
    async listRevocations() {
      return Array.from(revocations.values());
    },
    async getDeviceById(id) {
      return devices.get(id) ?? null;
    },
    async deleteDeviceById(id) {
      const existing = devices.get(id) ?? null;
      devices.delete(id);
      return existing;
    },
    async listWebhooks({ limit = 25, offset = 0 } = {}) {
      const all = Array.from(webhooks.values());
      return { webhooks: all.slice(offset, offset + limit), total: all.length };
    },
    async getWebhookById(eventId) {
      return webhooks.get(eventId) ?? null;
    },
    async updateWebhookPayload(eventId, payload) {
      const existing = webhooks.get(eventId);
      if (!existing) return null;
      const updated = { ...existing, payload };
      webhooks.set(eventId, updated);
      return updated;
    },
    async insertAuditLog(entry: AuditLogInput) {
      const row: AuditLogRow = {
        id: `audit_${auditLogs.length + 1}`,
        created_at: new Date().toISOString(),
        ...entry
      };
      auditLogs.push(row);
      return row;
    },
    async listAuditLogs({ limit = 25, offset = 0 } = {}) {
      return { logs: auditLogs.slice(offset, offset + limit), total: auditLogs.length };
    },
    async listPayments({ sinceIso, limit = 2000 } = {}) {
      const sinceMs = sinceIso ? Date.parse(sinceIso) : 0;
      return payments
        .filter((p) => !sinceMs || Date.parse(p.created_at) >= sinceMs)
        .slice(0, limit);
    },
    async listDevices({ jtis, limit = 5000 } = {}) {
      const jtiSet = jtis && jtis.length > 0 ? new Set(jtis) : null;
      return Array.from(devices.values())
        .filter((d) => !jtiSet || (d.license_jti ? jtiSet.has(d.license_jti) : false))
        .slice(0, limit);
    },
    async listSystemFlags() {
      return Array.from(systemFlags.values());
    },
    async upsertSystemFlag(row) {
      systemFlags.set(row.key, row);
      return row;
    }
  };

  return { adapter, auditLogs, revocations, licenses, devices, payments, systemFlags };
}

describe('admin-api security guards & control plane mutations', () => {
  let privateJwk: JsonWebKey;
  let publicJwk: JsonWebKey;

  beforeAll(async () => {
    const pair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    );
    privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  });

  const superAdminUser: AuthUserLike = {
    id: 'admin-uuid-1',
    email: ALLOWED_EMAIL,
    app_metadata: { role: 'super_admin' }
  };

  const aal2Token = makeFakeJwt({ sub: 'admin-uuid-1', email: ALLOWED_EMAIL, aal: 'aal2' });
  const aal1Token = makeFakeJwt({ sub: 'admin-uuid-1', email: ALLOWED_EMAIL, aal: 'aal1' });

  it('rejects wildcard CORS configuration and untrusted origins', () => {
    expect(resolveCorsHeaders('https://evil.example', '*').allowed).toBe(false);
    expect(resolveCorsHeaders('https://evil.example', ALLOWED_ORIGIN).allowed).toBe(false);
    const ok = resolveCorsHeaders(ALLOWED_ORIGIN, ALLOWED_ORIGIN);
    expect(ok.allowed).toBe(true);
    expect(ok.headers['Access-Control-Allow-Origin']).toBe(ALLOWED_ORIGIN);
    expect(ok.headers['Access-Control-Allow-Origin']).not.toBe('*');
  });

  it('rejects missing JWT with 401 and sets no-store + nosniff headers', async () => {
    const { adapter } = createInMemoryDb();
    const res = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN }
      }),
      {
        allowedOrigin: ALLOWED_ORIGIN,
        allowedEmails: [ALLOWED_EMAIL],
        verifyAuthUser: async () => superAdminUser,
        db: adapter
      }
    );
    expect(res.status).toBe(401);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('rejects non-admin role JWT with 403', async () => {
    const { adapter } = createInMemoryDb();
    const res = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`
        }
      }),
      {
        allowedOrigin: ALLOWED_ORIGIN,
        allowedEmails: [ALLOWED_EMAIL],
        verifyAuthUser: async () => ({
          id: 'user-1',
          email: ALLOWED_EMAIL,
          app_metadata: { role: 'user' }
        }),
        db: adapter
      }
    );
    expect(res.status).toBe(403);
  });

  it('rejects aal1 (no MFA) JWT with 403', async () => {
    const { adapter } = createInMemoryDb();
    const res = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal1Token}`
        }
      }),
      {
        allowedOrigin: ALLOWED_ORIGIN,
        allowedEmails: [ALLOWED_EMAIL],
        verifyAuthUser: async () => superAdminUser,
        db: adapter
      }
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('aal2');
  });

  it('rejects non-allowlisted email even if role is super_admin and MFA is aal2', async () => {
    const { adapter } = createInMemoryDb();
    const res = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`
        }
      }),
      {
        allowedOrigin: ALLOWED_ORIGIN,
        allowedEmails: [ALLOWED_EMAIL],
        verifyAuthUser: async () => ({
          id: 'admin-uuid-2',
          email: 'intruder@evil.com',
          app_metadata: { role: 'super_admin' }
        }),
        db: adapter
      }
    );
    expect(res.status).toBe(403);
  });

  it('enforces per-admin sliding-window rate limiting', async () => {
    const { adapter } = createInMemoryDb();
    const limiter = new SlidingWindowRateLimiter(1, 60_000);
    const makeReq = () =>
      handleAdminApiRequest(
        new Request('https://api.saboot.in/admin-api/overview', {
          method: 'GET',
          headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
        }),
        {
          allowedOrigin: ALLOWED_ORIGIN,
          allowedEmails: [ALLOWED_EMAIL],
          verifyAuthUser: async () => superAdminUser,
          db: adapter,
          rateLimiter: limiter,
          nowMs: () => 1_700_000_000_000
        }
      );

    expect((await makeReq()).status).toBe(200);
    expect((await makeReq()).status).toBe(429);
  });

  it('computes exact integer paise MRR and ARR from active licenses only', () => {
    const { mrrPaise, arrPaise, activeByPlan } = computeMrrArrPaise([
      {
        id: '1',
        jti: 'j1',
        plan: 'starter',
        billing_cycle: 'monthly',
        status: 'active',
        issued_at: '',
        expires_at: null
      },
      {
        id: '2',
        jti: 'j2',
        plan: 'claimradar',
        billing_cycle: 'annual',
        status: 'active',
        issued_at: '',
        expires_at: null
      },
      {
        id: '3',
        jti: 'j3',
        plan: 'warehouse',
        billing_cycle: 'monthly',
        status: 'revoked',
        issued_at: '',
        expires_at: null
      }
    ]);
    const expectedMrr =
      PLAN_PRICING_PAISE.starter.monthly + Math.round(PLAN_PRICING_PAISE.claimradar.annual / 12);
    expect(Number.isInteger(mrrPaise)).toBe(true);
    expect(Number.isInteger(arrPaise)).toBe(true);
    expect(mrrPaise).toBe(expectedMrr);
    expect(arrPaise).toBe(expectedMrr * 12);
    expect(activeByPlan).toEqual({ starter: 1, claimradar: 1, warehouse: 0 });
  });

  it('mints verifiable ES256 license on issue and writes immutable before/after audit logs on all mutations', async () => {
    const { adapter, auditLogs, revocations, devices } = createInMemoryDb();
    const commonOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      signingKeyJwk: privateJwk,
      kid: 'test-k1',
      nowMs: () => Date.parse('2026-12-26T00:00:00.000Z')
    };

    // 1. Issue license
    const issueRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/issue', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'claimradar', days: 365, seats: 2, customer_id: 'cust-1' })
      }),
      commonOpts
    );
    expect(issueRes.status).toBe(201);
    const issued = (await issueRes.json()) as { license: LicenseRow; license_key: string };
    expect(issued.license_key.split('.')).toHaveLength(3);
    expect(issued.license.token).toBe(issued.license_key);

    // Cryptographically verify the ES256 signature with the public key
    const [hB64, pB64, sB64] = issued.license_key.split('.');
    const sigBin = atob(sB64.replace(/-/g, '+').replace(/_/g, '/'));
    const sigBytes = new Uint8Array(sigBin.length);
    for (let i = 0; i < sigBin.length; i++) sigBytes[i] = sigBin.charCodeAt(i);
    const verifyKey = await crypto.subtle.importKey(
      'jwk',
      publicJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const validSig = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      sigBytes,
      new TextEncoder().encode(`${hB64}.${pB64}`)
    );
    expect(validSig).toBe(true);

    // 2. Patch license (upgrade plan + seats)
    const patchRes = await handleAdminApiRequest(
      new Request(`https://api.saboot.in/admin-api/licenses/${issued.license.jti}`, {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'warehouse', seats: 3 })
      }),
      commonOpts
    );
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { license: LicenseRow; license_key: string };
    expect(patched.license.plan).toBe('warehouse');
    expect(patched.license_key).toBeTruthy();
    expect(patched.license.token).toBe(patched.license_key);

    // 2b. GET /customers joins licenses and bound devices
    const custRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/customers', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      commonOpts
    );
    expect(custRes.status).toBe(200);
    const custBody = (await custRes.json()) as {
      customers: Array<CustomerRow & { licenses: LicenseRow[]; devices: DeviceRow[] }>;
    };
    expect(custBody.customers).toHaveLength(1);
    expect(custBody.customers[0].licenses.length).toBeGreaterThanOrEqual(2);
    expect(custBody.customers[0].devices.map((d) => d.id)).toContain('dev-1');
    // Raw signed JWT tokens must NOT be leaked inside GET /customers list payloads
    expect(custBody.customers[0].licenses.every((l) => l.token === undefined)).toBe(true);

    // 3. Revoke license
    const revRes = await handleAdminApiRequest(
      new Request(`https://api.saboot.in/admin-api/licenses/${issued.license.jti}/revoke`, {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ reason: 'Refund processed' })
      }),
      commonOpts
    );
    expect(revRes.status).toBe(200);
    expect(revocations.has(issued.license.jti)).toBe(true);

    // 4. Reinstate license
    const reinRes = await handleAdminApiRequest(
      new Request(`https://api.saboot.in/admin-api/licenses/${issued.license.jti}/reinstate`, {
        method: 'POST',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      commonOpts
    );
    expect(reinRes.status).toBe(200);
    expect(revocations.has(issued.license.jti)).toBe(false);

    // 5. Unbind device
    const delDevRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/devices/dev-1', {
        method: 'DELETE',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      commonOpts
    );
    expect(delDevRes.status).toBe(200);
    expect(devices.has('dev-1')).toBe(false);

    // 6. Reconcile webhook
    const recRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/webhooks/evt_1/reconcile', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ note: 'Settled manually' })
      }),
      commonOpts
    );
    expect(recRes.status).toBe(200);

    // Verify all 6 mutations produced immutable before/after audit log entries
    expect(auditLogs.map((l) => l.action)).toEqual([
      'license.issue',
      'license.update',
      'license.revoke',
      'license.reinstate',
      'device.unbind',
      'webhook.reconcile'
    ]);
    expect(auditLogs[0].before_state).toBeNull();
    expect(auditLogs[0].after_state?.plan).toBe('claimradar');
    expect(auditLogs[1].before_state?.plan).toBe('claimradar');
    expect(auditLogs[1].after_state?.plan).toBe('warehouse');
    expect(auditLogs[2].after_state?.status).toBe('revoked');
    expect(auditLogs[3].after_state?.status).toBe('active');
    expect(auditLogs[4].before_state?.id).toBe('dev-1');
    expect(auditLogs[4].after_state).toBeNull();
    expect(auditLogs[5].after_state?.reconciled).toBe(true);
  });

  it('enforces RS256 JWKS signature verification on REQUIRE_CF_ACCESS dual-gate', async () => {
    clearCfAccessJwksCache();
    const { adapter } = createInMemoryDb();

    const rsaPair = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256'
      },
      true,
      ['sign', 'verify']
    );
    const rsaPubJwk = await crypto.subtle.exportKey('jwk', rsaPair.publicKey);
    const cfKid = 'cf-test-kid-1';

    const b64url = (bytes: Uint8Array) => {
      let s = '';
      for (const b of bytes) s += String.fromCharCode(b);
      return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    const signRs256Jwt = async (payload: Record<string, unknown>, kid = cfKid) => {
      const enc = new TextEncoder();
      const h = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })));
      const p = b64url(enc.encode(JSON.stringify(payload)));
      const sig = await crypto.subtle.sign(
        { name: 'RSASSA-PKCS1-v1_5' },
        rsaPair.privateKey,
        enc.encode(`${h}.${p}`)
      );
      return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
    };

    let jwksFetchCount = 0;
    const mockJwksFetch: typeof fetch = async (input) => {
      jwksFetchCount += 1;
      expect(String(input)).toBe('https://saboot.cloudflareaccess.com/cdn-cgi/access/certs');
      return new Response(
        JSON.stringify({
          keys: [{ ...rsaPubJwk, kid: cfKid, alg: 'RS256', use: 'sig' }]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const futureExp = Math.floor(Date.parse('2027-01-01T00:00:00.000Z') / 1000);
    const baseOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      requireCfAccess: true,
      cfAccessAud: 'saboot-admin-aud',
      cfAccessTeamDomain: 'saboot.cloudflareaccess.com',
      cfAccessFetchImpl: mockJwksFetch,
      nowMs: () => Date.parse('2026-12-26T00:00:00.000Z')
    };

    // 1. Missing header -> 403
    const missing = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      baseOpts
    );
    expect(missing.status).toBe(403);

    // 2. Missing team domain -> fail closed 403
    const validCfJwt = await signRs256Jwt({ aud: 'saboot-admin-aud', exp: futureExp });
    const missingDomain = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': validCfJwt
        }
      }),
      { ...baseOpts, cfAccessTeamDomain: undefined }
    );
    expect(missingDomain.status).toBe(403);

    // 3. Forged/unsigned JWT (even with valid aud & exp) -> 403
    const forgedJwt = makeFakeJwt({ aud: 'saboot-admin-aud', exp: futureExp });
    const forged = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': forgedJwt
        }
      }),
      baseOpts
    );
    expect(forged.status).toBe(403);

    // 4. Tampered RS256 payload -> 403
    const [vh, vp, vs] = validCfJwt.split('.');
    const tamperedPayload = b64url(
      new TextEncoder().encode(JSON.stringify({ aud: 'saboot-admin-aud', exp: futureExp + 60 }))
    );
    const tampered = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': `${vh}.${tamperedPayload}.${vs}`
        }
      }),
      baseOpts
    );
    expect(tampered.status).toBe(403);

    // 5. Properly signed RS256 JWT with wrong audience -> 403
    const wrongAudJwt = await signRs256Jwt({ aud: 'other-aud', exp: futureExp });
    const wrongAud = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': wrongAudJwt
        }
      }),
      baseOpts
    );
    expect(wrongAud.status).toBe(403);

    // 6. Valid RS256 signature, matching aud, unexpired exp -> 200
    const valid = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': validCfJwt
        }
      }),
      baseOpts
    );
    expect(valid.status).toBe(200);

    // 7. Second valid call reuses cached JWKS (1 fetch total)
    const validCached = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': validCfJwt
        }
      }),
      baseOpts
    );
    expect(validCached.status).toBe(200);
    expect(jwksFetchCount).toBe(1);

    // 8. Missing CF_ACCESS_AUD fails closed with 403 when requireCfAccess=true
    const noAud = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': validCfJwt
        }
      }),
      { ...baseOpts, cfAccessAud: '' }
    );
    expect(noAud.status).toBe(403);
    clearCfAccessJwksCache();
  });

  it('rejects unknown fields, out-of-range days/seats, duplicate UTRs, and short revocation reasons', async () => {
    const { adapter } = createInMemoryDb();
    const commonOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      signingKeyJwk: privateJwk,
      kid: 'test-k1',
      nowMs: () => Date.parse('2026-12-26T00:00:00.000Z')
    };

    // Unknown field rejected
    const unknownField = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/issue', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'starter', days: 30, seats: 1, evil_extra: true })
      }),
      commonOpts
    );
    expect(unknownField.status).toBe(400);

    // Out-of-range days & seats rejected
    const badDays = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/issue', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'starter', days: 9999, seats: 1 })
      }),
      commonOpts
    );
    expect(badDays.status).toBe(400);

    const badSeats = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/issue', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'starter', days: 30, seats: 99 })
      }),
      commonOpts
    );
    expect(badSeats.status).toBe(400);

    // Duplicate UTR rejected with 409
    const firstUtr = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/issue', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'starter', days: 30, seats: 1, payment_ref: 'UTR123456789' })
      }),
      commonOpts
    );
    expect(firstUtr.status).toBe(201);

    const dupUtr = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/issue', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'claimradar', days: 30, seats: 1, payment_ref: 'UTR123456789' })
      }),
      commonOpts
    );
    expect(dupUtr.status).toBe(409);

    // Short revocation reason rejected
    const badRevoke = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing/revoke', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ reason: 'no' })
      }),
      commonOpts
    );
    expect(badRevoke.status).toBe(400);
  });

  it('handles GET/PATCH /system-flags with validation and before/after audit log', async () => {
    const { adapter, auditLogs } = createInMemoryDb();
    const commonOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      nowMs: () => Date.parse('2026-12-26T00:00:00.000Z')
    };

    const initialRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/system-flags', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      commonOpts
    );
    expect(initialRes.status).toBe(200);
    const initialBody = (await initialRes.json()) as {
      flags: Record<string, boolean>;
    };
    expect(initialBody.flags).toEqual({
      maintenanceBanner: false,
      pauseSelfServeCheckout: false,
      enforceStrictSeatBinding: true
    });

    // Reject unknown flag key
    const badKey = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/system-flags', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ key: 'unknownFlag', value: true })
      }),
      commonOpts
    );
    expect(badKey.status).toBe(400);

    // Reject non-boolean value
    const badVal = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/system-flags', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ key: 'maintenanceBanner', value: 'yes' })
      }),
      commonOpts
    );
    expect(badVal.status).toBe(400);

    // Valid toggle persists and writes immutable audit log
    const patchRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/system-flags', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          key: 'maintenanceBanner',
          value: true,
          reason: 'Scheduled DB maintenance'
        })
      }),
      commonOpts
    );
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as { flags: Record<string, boolean> };
    expect(patchBody.flags.maintenanceBanner).toBe(true);

    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('system.flag_update');
    expect(auditLogs[0].before_state).toEqual({ maintenanceBanner: false });
    expect(auditLogs[0].after_state).toEqual({
      maintenanceBanner: true,
      reason: 'Scheduled DB maintenance'
    });
  });

  it('clears abuse_flagged via PATCH /licenses/:jti with mandatory reason and audit log', async () => {
    const { adapter, auditLogs, licenses } = createInMemoryDb();
    const existing = licenses.get('jti-existing')!;
    licenses.set('jti-existing', {
      ...existing,
      abuse_flagged: true,
      abuse_reason: '4 devices in 7 days',
      abuse_flagged_at: '2026-12-25T10:00:00.000Z'
    });

    const commonOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      signingKeyJwk: privateJwk,
      kid: 'cp-dev-1',
      nowMs: () => Date.parse('2026-12-26T00:00:00.000Z')
    };

    // Missing/short reason rejected
    const missingReason = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ clearAbuseFlag: true, reason: 'ok' })
      }),
      commonOpts
    );
    expect(missingReason.status).toBe(400);

    const clearRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          clearAbuseFlag: true,
          reason: 'Confirmed warehouse moved to new PC'
        })
      }),
      commonOpts
    );
    expect(clearRes.status).toBe(200);
    const updated = licenses.get('jti-existing')!;
    expect(updated.abuse_flagged).toBe(false);
    expect(updated.abuse_reason).toBeNull();
    expect(updated.abuse_flagged_at).toBeNull();

    expect(auditLogs[0].action).toBe('license.clear_abuse_flag');
    expect(auditLogs[0].before_state?.abuse_flagged).toBe(true);
    expect(auditLogs[0].after_state?.abuse_flagged).toBe(false);
  });

  it('aggregates real revenueTrend30d in integer paise across IST day boundaries without double counting', async () => {
    const nowMs = Date.parse('2026-12-26T12:00:00.000Z');
    const trend = computeRevenueTrend30dIst({
      payments: [
        {
          razorpay_payment_id: 'pay_ist_1',
          amount: 249_900,
          currency: 'INR',
          status: 'captured',
          created_at: '2026-12-25T18:25:00.000Z' // 25 Dec 23:55 IST
        },
        {
          razorpay_payment_id: 'pay_ist_2',
          amount: 449_900,
          currency: 'INR',
          status: 'captured',
          created_at: '2026-12-25T18:35:00.000Z' // 26 Dec 00:05 IST
        },
        {
          razorpay_payment_id: 'pay_failed_1',
          amount: 899_900,
          currency: 'INR',
          status: 'failed',
          created_at: '2026-12-26T05:00:00.000Z'
        }
      ],
      webhooks: [
        // Duplicate of pay_ist_2 — MUST NOT double count
        {
          event_id: 'evt_dup_2',
          event_type: 'payment.captured',
          payload: {
            payload: { payment: { entity: { id: 'pay_ist_2', amount: 449_900, currency: 'INR' } } }
          },
          processed_at: '2026-12-25T18:35:10.000Z'
        },
        // Webhook-only captured payment not yet in cp_payments
        {
          event_id: 'evt_only_3',
          event_type: 'payment.captured',
          payload: {
            payload: { payment: { entity: { id: 'pay_wh_3', amount: 899_900, currency: 'INR' } } }
          },
          processed_at: '2026-12-26T06:00:00.000Z'
        }
      ],
      nowMs
    });

    expect(trend).toHaveLength(30);
    const dec25 = trend.find((d) => d.date === '2026-12-25');
    const dec26 = trend.find((d) => d.date === '2026-12-26');
    expect(dec25).toEqual({ date: '2026-12-25', amountPaise: 249_900, count: 1 });
    expect(dec26).toEqual({ date: '2026-12-26', amountPaise: 449_900 + 899_900, count: 2 });
    expect(Number.isInteger(dec26!.amountPaise)).toBe(true);

    const { adapter, payments } = createInMemoryDb();
    payments.push({
      razorpay_payment_id: 'pay_ov_1',
      amount: 59900,
      currency: 'INR',
      status: 'captured',
      created_at: '2026-12-26T08:00:00.000Z'
    });
    const ovRes = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      {
        allowedOrigin: ALLOWED_ORIGIN,
        allowedEmails: [ALLOWED_EMAIL],
        verifyAuthUser: async () => superAdminUser,
        db: adapter,
        kid: 'cp-dev-1',
        nowMs: () => nowMs
      }
    );
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as {
      activeJwtKid: string;
      manualSalesCount: number;
      manualSalesMilestone: number;
      razorpaySubscriptionsUnlocked: boolean;
      webhookSuccessRatePct: number;
      revenueTrend30d: Array<{ date: string; amountPaise: number; count: number }>;
    };
    expect(ov.activeJwtKid).toBe('cp-dev-1');
    expect(ov.manualSalesCount).toBe(1);
    expect(ov.manualSalesMilestone).toBe(20);
    expect(ov.razorpaySubscriptionsUnlocked).toBe(false);
    expect(ov.webhookSuccessRatePct).toBe(0);
    expect(ov.revenueTrend30d).toHaveLength(30);
    expect(ov.revenueTrend30d.find((d) => d.date === '2026-12-26')?.amountPaise).toBe(59900);
  });

  it('strictly validates PATCH /licenses/:jti, extends expired licenses from now, rejects bad reconcile keys, and handles bad URI params', async () => {
    const { adapter, licenses } = createInMemoryDb();
    const nowIso = '2026-12-26T00:00:00.000Z';
    const nowMs = Date.parse(nowIso);
    const existing = licenses.get('jti-existing')!;
    licenses.set('jti-existing', {
      ...existing,
      expires_at: '2026-12-01T00:00:00.000Z' // expired 25 days ago
    });

    const commonOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      signingKeyJwk: privateJwk,
      kid: 'cp-dev-1',
      nowMs: () => nowMs
    };

    // Unknown field on PATCH /licenses/:jti -> 400
    const badPatchKey = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ plan: 'starter', unexpected: 1 })
      }),
      commonOpts
    );
    expect(badPatchKey.status).toBe(400);

    // Invalid status & extend_days -> 400
    const badStatus = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ status: 'super_active' })
      }),
      commonOpts
    );
    expect(badStatus.status).toBe(400);

    const badExtend = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ extend_days: -10 })
      }),
      commonOpts
    );
    expect(badExtend.status).toBe(400);

    // Extending an expired license adds days from NOW, not the past expiry
    const okExtend = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/licenses/jti-existing', {
        method: 'PATCH',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ extend_days: 30 })
      }),
      commonOpts
    );
    expect(okExtend.status).toBe(200);
    const updatedExpMs = Date.parse(licenses.get('jti-existing')!.expires_at!);
    expect(updatedExpMs).toBe(nowMs + 30 * 86_400_000);

    // Unknown field on webhook reconcile -> 400
    const badReconcile = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/webhooks/evt_1/reconcile', {
        method: 'POST',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({ note: 'ok', extra: true })
      }),
      commonOpts
    );
    expect(badReconcile.status).toBe(400);

    // Malformed URI encoding -> 400 (not 500)
    const badUri = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/customers/%E0%A4%A', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      commonOpts
    );
    expect(badUri.status).toBe(400);
  });

  it('POST /customers creates a customer with audit log, validates fields, and rejects duplicate emails (409)', async () => {
    const customers: CustomerRow[] = [];
    const auditLogs: AuditLogInput[] = [];
    const nowIso = '2026-12-28T08:00:00.000Z';

    const db: AdminDbAdapter = {
      async listCustomers({ search }) {
        const filtered = search
          ? customers.filter((c) => c.email.toLowerCase().includes(search.toLowerCase()))
          : customers;
        return { customers: filtered, total: filtered.length };
      },
      async createCustomer(row) {
        const created: CustomerRow = {
          id: `cust-${customers.length + 1}`,
          email: row.email,
          business_name: row.business_name ?? null,
          phone: row.phone ?? null,
          notes: row.notes ?? null,
          status: row.status ?? 'active',
          gstin: null,
          created_at: nowIso,
          updated_at: nowIso
        };
        customers.push(created);
        return created;
      },
      async getCustomerById() {
        return null;
      },
      async listLicenses() {
        return [];
      },
      async getLicenseByJti() {
        return null;
      },
      async createLicense() {
        throw new Error('unused');
      },
      async updateLicenseByJti() {
        return null;
      },
      async upsertRevocation() {
        throw new Error('unused');
      },
      async deleteRevocation() {
        return null;
      },
      async listRevocations() {
        return [];
      },
      async getDeviceById() {
        return null;
      },
      async deleteDeviceById() {
        return null;
      },
      async listWebhooks() {
        return { webhooks: [], total: 0 };
      },
      async getWebhookById() {
        return null;
      },
      async updateWebhookPayload() {
        return null;
      },
      async insertAuditLog(entry) {
        auditLogs.push(entry);
        return { ...entry, id: `aud-${auditLogs.length}`, created_at: nowIso };
      },
      async listAuditLogs() {
        return { logs: [], total: 0 };
      }
    };

    const aal2Token = makeFakeJwt({ aal: 'aal2', sub: 'admin-1', email: ALLOWED_EMAIL });
    const opts = {
      db,
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => ({
        id: 'admin-1',
        email: ALLOWED_EMAIL,
        app_metadata: { role: 'super_admin' }
      }),
      rateLimiter: new SlidingWindowRateLimiter(100, 60_000),
      signingKeyJwk: null,
      kid: 'test-kid'
    };

    const post = (body: unknown) =>
      handleAdminApiRequest(
        new Request('https://api.saboot.in/admin-api/customers', {
          method: 'POST',
          headers: {
            origin: ALLOWED_ORIGIN,
            authorization: `Bearer ${aal2Token}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify(body)
        }),
        opts
      );

    // 1. Valid creation -> 201 + audit log
    const createdRes = await post({
      email: 'Owner@Example.com',
      business_name: 'SABOOT Owner',
      phone: '+91 9900112233',
      notes: 'Owner test account'
    });
    expect(createdRes.status).toBe(201);
    const createdBody = (await createdRes.json()) as { ok: boolean; customer: CustomerRow };
    expect(createdBody.ok).toBe(true);
    expect(createdBody.customer.email).toBe('owner@example.com');
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('customer.created');

    // 2. Duplicate email (case-insensitive) -> 409
    const dupRes = await post({ email: 'owner@example.com' });
    expect(dupRes.status).toBe(409);

    // 3. Invalid email -> 400
    const badEmailRes = await post({ email: 'not-an-email' });
    expect(badEmailRes.status).toBe(400);

    // 4. Unknown extra field -> 400
    const extraFieldRes = await post({ email: 'new@example.com', is_admin: true });
    expect(extraFieldRes.status).toBe(400);

    // 5. Invalid phone -> 400
    const badPhoneRes = await post({ email: 'new2@example.com', phone: 'abc' });
    expect(badPhoneRes.status).toBe(400);
  });
});
