import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SabootDB } from '../db/schema';

describe('Dexie v4 → v5 migration (SHA-256 hash chain & dualCamera)', () => {
  it('preserves existing v4 recordings and returnVideos while initializing hash fields', async () => {
    const dbName = `saboot-migration-v5-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    // Create legacy v4 database
    const legacy = new Dexie(dbName);
    legacy.version(4).stores({
      orders: '++id, awb, orderId, sku, courier, marketplace, batchId, createdAt',
      batches: 'id, createdAt',
      recordings: '++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace',
      claims:
        '++id, awb, status, marketplace, deadlineAt, returnScanAt, filedAt, resolvedAt, claimKitGeneratedAt',
      license_state: 'key',
      usage_counters: 'date',
      settings: 'key',
      vault: 'key',
      media_cache: 'id, savedAt',
      returnVideos: '++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial',
      checklistResults: '++id, returnVideoId, awb, stepId, completed, timestamp'
    });
    await legacy.open();

    await legacy.table('recordings').add({
      awb: 'LEGACYAWB123',
      orderId: 'ORD-OLD-1',
      sku: 'SKU-OLD',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: 1730000000000,
      endedAt: 1730000015000,
      durationSec: 15,
      videoMime: 'video/mp4',
      videoBytes: 123456,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-10-27/Dispatch/LEGACYAWB123',
      demo: false,
      flagged: false
    });

    await legacy.table('returnVideos').add({
      awb: 'LEGACYAWB123',
      orderId: 'ORD-OLD-1',
      sku: 'SKU-OLD',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      condition: 'damaged',
      startedAt: 1730100000000,
      endedAt: 1730100020000,
      durationSec: 20,
      videoMime: 'video/mp4',
      videoBytes: 223456,
      vaultPath: '2026-10-28/Return/LEGACYAWB123',
      partial: false,
      checklistCompletedCount: 6,
      checklistTotalCount: 6,
      demo: false
    });

    legacy.close();

    // Open with SabootDB v5 and verify migration preserved data
    const upgraded = new SabootDB(dbName);
    await upgraded.open();

    const recs = await upgraded.recordings.toArray();
    expect(recs).toHaveLength(1);
    expect(recs[0].awb).toBe('LEGACYAWB123');
    expect(recs[0].videoBytes).toBe(123456);
    expect(recs[0].sha256).toBe('');
    expect(recs[0].prevHash).toBe('');
    expect(recs[0].dualCamera).toBe(false);

    const rvs = await upgraded.returnVideos.toArray();
    expect(rvs).toHaveLength(1);
    expect(rvs[0].condition).toBe('damaged');
    expect(rvs[0].sha256).toBe('');
    expect(rvs[0].prevHash).toBe('');

    upgraded.close();
    await Dexie.delete(dbName);
  });
});
