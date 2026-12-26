import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SabootDB } from '../db/schema';

describe('Dexie v5 → v6 migration (operators, seals, weight, supervisor audit)', () => {
  it('preserves v5 recordings and returnVideos while initializing v6 defaults and operators store', async () => {
    const dbName = `saboot-migration-v6-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const legacy = new Dexie(dbName);
    legacy.version(5).stores({
      orders: '++id, awb, orderId, sku, courier, marketplace, batchId, createdAt',
      batches: 'id, createdAt',
      recordings: '++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace, sha256',
      claims:
        '++id, awb, status, marketplace, deadlineAt, returnScanAt, filedAt, resolvedAt, claimKitGeneratedAt',
      license_state: 'key',
      usage_counters: 'date',
      settings: 'key',
      vault: 'key',
      media_cache: 'id, savedAt',
      returnVideos:
        '++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial, sha256',
      checklistResults: '++id, returnVideoId, awb, stepId, completed, timestamp'
    });
    await legacy.open();

    await legacy.table('recordings').add({
      awb: 'V5AWB999',
      orderId: 'ORD-V5-1',
      sku: 'SKU-V5',
      size: 'L',
      qty: 1,
      courier: 'Ekart',
      marketplace: 'Flipkart',
      type: 'dispatch',
      startedAt: 1735000000000,
      endedAt: 1735000012000,
      durationSec: 12,
      videoMime: 'video/mp4',
      videoBytes: 98765,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-12-24/Dispatch/V5AWB999',
      demo: false,
      flagged: false,
      sha256: 'a'.repeat(64),
      prevHash: 'GENESIS',
      dualCamera: false
    });

    await legacy.table('returnVideos').add({
      awb: 'V5AWB999',
      orderId: 'ORD-V5-1',
      sku: 'SKU-V5',
      size: 'L',
      qty: 1,
      courier: 'Ekart',
      marketplace: 'Flipkart',
      condition: 'empty',
      startedAt: 1735100000000,
      endedAt: 1735100018000,
      durationSec: 18,
      videoMime: 'video/mp4',
      videoBytes: 88765,
      vaultPath: '2026-12-25/Return/V5AWB999',
      partial: false,
      checklistCompletedCount: 6,
      checklistTotalCount: 6,
      demo: false,
      sha256: 'b'.repeat(64),
      prevHash: 'a'.repeat(64)
    });

    legacy.close();

    const upgraded = new SabootDB(dbName);
    await upgraded.open();

    const recs = await upgraded.recordings.toArray();
    expect(recs).toHaveLength(1);
    expect(recs[0].sha256).toBe('a'.repeat(64));
    expect(recs[0].supervisorStatus).toBe('pending');
    expect(recs[0].itemScans).toEqual([]);

    const rvs = await upgraded.returnVideos.toArray();
    expect(rvs).toHaveLength(1);
    expect(rvs[0].sealMatchStatus).toBe('missing');

    const opId = await upgraded.operators.add({
      name: 'Ramesh',
      role: 'operator',
      pinSalt: 'deadbeef',
      pinHash: 'c'.repeat(64),
      active: true,
      createdAt: Date.now()
    });
    expect(opId).toBeGreaterThan(0);

    upgraded.close();
    await Dexie.delete(dbName);
  });
});
