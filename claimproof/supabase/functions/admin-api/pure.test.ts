import { beforeAll, describe, expect, it } from 'vitest';
import {
  computeMrrArrPaise,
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
  type RevocationRow,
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
    }
  };

  return { adapter, auditLogs, revocations, licenses, devices };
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

  it('enforces optional REQUIRE_CF_ACCESS dual-gate header verification', async () => {
    const { adapter } = createInMemoryDb();
    const cfJwt = makeFakeJwt({
      aud: 'saboot-admin-aud',
      exp: Math.floor(Date.parse('2027-01-01T00:00:00.000Z') / 1000)
    });
    const baseOpts = {
      allowedOrigin: ALLOWED_ORIGIN,
      allowedEmails: [ALLOWED_EMAIL],
      verifyAuthUser: async () => superAdminUser,
      db: adapter,
      requireCfAccess: true,
      cfAccessAud: 'saboot-admin-aud',
      nowMs: () => Date.parse('2026-12-26T00:00:00.000Z')
    };

    const missing = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: { origin: ALLOWED_ORIGIN, authorization: `Bearer ${aal2Token}` }
      }),
      baseOpts
    );
    expect(missing.status).toBe(403);

    const wrongAud = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': makeFakeJwt({
            aud: 'other-aud',
            exp: Math.floor(Date.parse('2027-01-01T00:00:00.000Z') / 1000)
          })
        }
      }),
      baseOpts
    );
    expect(wrongAud.status).toBe(403);

    const valid = await handleAdminApiRequest(
      new Request('https://api.saboot.in/admin-api/overview', {
        method: 'GET',
        headers: {
          origin: ALLOWED_ORIGIN,
          authorization: `Bearer ${aal2Token}`,
          'cf-access-jwt-assertion': cfJwt
        }
      }),
      baseOpts
    );
    expect(valid.status).toBe(200);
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
});
