import { describe, expect, it } from 'vitest';
import {
  handleAccountLicenseRequest,
  type AccountDeviceRow,
  type AccountLicenseDbAdapter,
  type AccountLicenseRow,
  type CustomerRow
} from './pure.ts';

const ORIGIN = 'https://saboot.in';
const FP1 = '1'.repeat(64);
const FP2 = '2'.repeat(64);
const FP3 = '3'.repeat(64);
const FP4 = '4'.repeat(64);

function createMockAccountDb() {
  const customers = new Map<string, CustomerRow>([
    [
      'cust_wh',
      { id: 'cust_wh', email: 'buyer@warehouse.in', auth_user_id: null, status: 'active' }
    ],
    [
      'cust_other',
      { id: 'cust_other', email: 'other@seller.in', auth_user_id: 'uid_other', status: 'active' }
    ]
  ]);
  const licenses: AccountLicenseRow[] = [
    {
      id: 'lic_wh',
      customer_id: 'cust_wh',
      owner: null,
      jti: 'cp_wh_1',
      plan: 'warehouse',
      status: 'active',
      seats: 3,
      max_seats: 3,
      expires_at: '2027-12-27T00:00:00.000Z',
      token: 'eyJhbGciOiJFUzI1NiJ9.WAREHOUSE.SIG'
    },
    {
      id: 'lic_other',
      customer_id: 'cust_other',
      owner: 'uid_other',
      jti: 'cp_other_1',
      plan: 'starter',
      status: 'active',
      seats: 1,
      max_seats: 1,
      expires_at: '2027-12-27T00:00:00.000Z',
      token: 'eyJhbGciOiJFUzI1NiJ9.OTHER.SIG'
    }
  ];
  const devices = new Map<string, AccountDeviceRow>([
    [
      'dev_other_1',
      {
        id: 'dev_other_1',
        license_jti: 'cp_other_1',
        owner: 'uid_other',
        fingerprint_hash: '9'.repeat(64),
        label: 'Other Seller PC',
        created_at: '2026-12-01T00:00:00.000Z',
        last_seen_at: '2026-12-01T00:00:00.000Z',
        revoked_at: null
      }
    ]
  ]);
  const revocations = new Set<string>();
  const auditLogs: Array<{ action: string; jti?: string; details?: Record<string, unknown> }> = [];
  let seq = 1;

  const db: AccountLicenseDbAdapter = {
    async findCustomerByAuthUserId(uid) {
      for (const c of customers.values()) {
        if (c.auth_user_id === uid) return c;
      }
      return null;
    },
    async findCustomerByEmail(email) {
      for (const c of customers.values()) {
        if (c.email.toLowerCase() === email.toLowerCase()) return c;
      }
      return null;
    },
    async linkCustomerAuthUser(customerId, authUserId) {
      const c = customers.get(customerId);
      if (c) customers.set(customerId, { ...c, auth_user_id: authUserId });
    },
    async listCustomerLicenses({ customerId, ownerId }) {
      return licenses.filter((l) => l.customer_id === customerId || l.owner === ownerId);
    },
    async isJtiRevoked(jti) {
      return revocations.has(jti);
    },
    async listActiveDevicesByJti(jti) {
      return Array.from(devices.values())
        .filter((d) => d.license_jti === jti && !d.revoked_at)
        .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
    },
    async upsertDevice({ jti, owner, fingerprintHash, label, nowIso }) {
      for (const [id, d] of devices.entries()) {
        if (d.fingerprint_hash === fingerprintHash) {
          const updated: AccountDeviceRow = {
            ...d,
            license_jti: jti,
            owner,
            label: label ?? d.label,
            last_seen_at: nowIso,
            revoked_at: null
          };
          devices.set(id, updated);
          return updated;
        }
      }
      const id = `dev_${seq++}`;
      const row: AccountDeviceRow = {
        id,
        license_jti: jti,
        owner,
        fingerprint_hash: fingerprintHash,
        fingerprint_sha: fingerprintHash,
        label,
        created_at: new Date(Date.parse(nowIso) + seq).toISOString(),
        last_seen_at: nowIso,
        revoked_at: null
      };
      devices.set(id, row);
      return row;
    },
    async getDeviceById(id) {
      return devices.get(id) ?? null;
    },
    async revokeDeviceById(id, nowIso) {
      const d = devices.get(id);
      if (d) devices.set(id, { ...d, revoked_at: nowIso });
    },
    async insertAuditLog(entry) {
      auditLogs.push({ action: entry.action, jti: entry.jti, details: entry.details });
    }
  };

  return { db, customers, devices, auditLogs };
}

describe('account-license Edge Function security & self-serve seats', () => {
  const users: Record<string, { id: string; email: string; email_confirmed_at: string | null }> = {
    tok_wh: { id: 'uid_wh', email: 'Buyer@Warehouse.IN', email_confirmed_at: '2026-12-01T00:00:00.000Z' },
    tok_other: { id: 'uid_other', email: 'other@seller.in', email_confirmed_at: '2026-12-01T00:00:00.000Z' },
    tok_unverified: { id: 'uid_unv', email: 'Buyer@Warehouse.IN', email_confirmed_at: null }
  };

  it('rejects unauthenticated requests with 401 and blocks disallowed CORS origins with 403', async () => {
    const { db } = createMockAccountDb();
    const opts = {
      allowedOriginsCsv: ORIGIN,
      verifyAuthUser: async (tok: string) => users[tok] ?? null,
      db,
      nowMs: () => Date.parse('2026-12-27T05:00:00.000Z')
    };

    const noAuth = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/me', {
        method: 'GET',
        headers: { origin: ORIGIN }
      }),
      opts
    );
    expect(noAuth.status).toBe(401);

    const badTok = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/me', {
        method: 'GET',
        headers: { origin: ORIGIN, authorization: 'Bearer invalid' }
      }),
      opts
    );
    expect(badTok.status).toBe(401);

    const badOrigin = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/me', {
        method: 'GET',
        headers: { origin: 'https://evil.example', authorization: 'Bearer tok_wh' }
      }),
      opts
    );
    expect(badOrigin.status).toBe(403);
  });

  it('blocks cross-customer IDOR device unbind attempts with 403 Forbidden', async () => {
    const { db, devices, auditLogs } = createMockAccountDb();
    const opts = {
      allowedOriginsCsv: ORIGIN,
      verifyAuthUser: async (tok: string) => users[tok] ?? null,
      db,
      nowMs: () => Date.parse('2026-12-27T05:00:00.000Z')
    };

    const idorRes = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/devices/dev_other_1', {
        method: 'DELETE',
        headers: { origin: ORIGIN, authorization: 'Bearer tok_wh' }
      }),
      opts
    );
    expect(idorRes.status).toBe(403);
    expect(devices.get('dev_other_1')?.revoked_at).toBeNull();
    expect(auditLogs).toHaveLength(0);
  });

  it('links auth_user_id on first match, lets Warehouse activate 3 PCs, blocks 4th, and allows self-unbind swap', async () => {
    const { db, customers, auditLogs } = createMockAccountDb();
    const opts = {
      allowedOriginsCsv: ORIGIN,
      verifyAuthUser: async (tok: string) => users[tok] ?? null,
      db,
      nowMs: () => Date.parse('2026-12-27T05:00:00.000Z')
    };

    const claim = async (fp: string, label: string) =>
      handleAccountLicenseRequest(
        new Request('https://api.saboot.in/account-license/claim', {
          method: 'POST',
          headers: {
            origin: ORIGIN,
            authorization: 'Bearer tok_wh',
            'content-type': 'application/json'
          },
          body: JSON.stringify({ deviceFingerprintHash: fp, deviceLabel: label })
        }),
        opts
      );

    // 1. Activate PC #1, #2, #3 cleanly (links auth_user_id on first email match)
    const r1 = await (await claim(FP1, 'Packing PC 1')).json();
    expect(customers.get('cust_wh')?.auth_user_id).toBe('uid_wh');
    expect(r1.status).toBe('valid');
    expect(r1.token).toContain('WAREHOUSE');
    expect(r1.account.seatsUsed).toBe(1);
    expect(r1.account.seatsTotal).toBe(3);

    const r2 = await (await claim(FP2, 'Packing PC 2')).json();
    expect(r2.status).toBe('valid');
    expect(r2.account.seatsUsed).toBe(2);

    const r3 = await (await claim(FP3, 'Returns PC 3')).json();
    expect(r3.status).toBe('valid');
    expect(r3.account.seatsUsed).toBe(3);

    // 2. 4th PC gets seat_limit_exceeded with NO token leaked + bound devices list
    const r4 = await (await claim(FP4, 'New Replacement PC')).json();
    expect(r4.status).toBe('seat_limit_exceeded');
    expect(r4.maxSeats).toBe(3);
    expect(r4.token).toBeNull();
    expect(r4.devices).toHaveLength(3);

    // 3. Self-unbind PC #2 and confirm audit log
    const pc2 = (r4.devices as Array<{ id: string; label: string }>).find(
      (d) => d.label === 'Packing PC 2'
    )!;
    const unbindRes = await handleAccountLicenseRequest(
      new Request(`https://api.saboot.in/account-license/devices/${pc2.id}`, {
        method: 'DELETE',
        headers: { origin: ORIGIN, authorization: 'Bearer tok_wh' }
      }),
      opts
    );
    expect(unbindRes.status).toBe(200);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('self_service_device_unbind');
    expect(auditLogs[0].jti).toBe('cp_wh_1');

    // 4. Replacement PC #4 now activates cleanly (seatsUsed = 3 / 3)
    const r4Retry = await (await claim(FP4, 'New Replacement PC')).json();
    expect(r4Retry.status).toBe('valid');
    expect(r4Retry.token).toContain('WAREHOUSE');
    expect(r4Retry.account.seatsUsed).toBe(3);
    expect(r4Retry.account.seatsTotal).toBe(3);
  });

  it('rejects unverified emails, suspended customers, empty claim fingerprint, malformed deviceId, and cross-account fingerprint conflicts', async () => {
    const { db, customers } = createMockAccountDb();
    const opts = {
      allowedOriginsCsv: ORIGIN,
      verifyAuthUser: async (tok: string) => users[tok] ?? null,
      db,
      nowMs: () => Date.parse('2026-12-27T05:00:00.000Z')
    };

    // Unverified email cannot claim a paying customer's account
    const unvRes = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/me', {
        method: 'GET',
        headers: { origin: ORIGIN, authorization: 'Bearer tok_unverified' }
      }),
      opts
    );
    expect(unvRes.status).toBe(403);
    expect(customers.get('cust_wh')?.auth_user_id).toBeNull();

    // POST /claim requires a valid deviceFingerprintHash
    const emptyClaim = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/claim', {
        method: 'POST',
        headers: {
          origin: ORIGIN,
          authorization: 'Bearer tok_wh',
          'content-type': 'application/json'
        },
        body: JSON.stringify({})
      }),
      opts
    );
    expect(emptyClaim.status).toBe(400);

    // Malformed device ID returns 400 (not 500)
    const badId = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/devices/bad!id%20here', {
        method: 'DELETE',
        headers: { origin: ORIGIN, authorization: 'Bearer tok_wh' }
      }),
      opts
    );
    expect(badId.status).toBe(400);

    // Conflict when fingerprint is bound to another active account -> 409
    const conflictDb: AccountLicenseDbAdapter = {
      ...db,
      async upsertDevice() {
        const err = new Error('conflict') as Error & { code?: string };
        err.code = 'DEVICE_BOUND_OTHER_ACCOUNT';
        throw err;
      }
    };
    const conflictRes = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/claim', {
        method: 'POST',
        headers: {
          origin: ORIGIN,
          authorization: 'Bearer tok_wh',
          'content-type': 'application/json'
        },
        body: JSON.stringify({ deviceFingerprintHash: FP1, deviceLabel: 'Shared PC' })
      }),
      { ...opts, db: conflictDb }
    );
    expect(conflictRes.status).toBe(409);

    // Suspended customer -> 403
    customers.set('cust_wh', { ...customers.get('cust_wh')!, status: 'suspended' });
    const suspRes = await handleAccountLicenseRequest(
      new Request('https://api.saboot.in/account-license/me', {
        method: 'GET',
        headers: { origin: ORIGIN, authorization: 'Bearer tok_wh' }
      }),
      opts
    );
    expect(suspRes.status).toBe(403);
  });
});
