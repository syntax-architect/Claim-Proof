import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SabootDB } from '../db/schema';

describe('Dexie v7 → v8 migration (skuLocations & rtoPincodes)', () => {
  it('preserves existing v7 records while introducing skuLocations and rtoPincodes', async () => {
    const dbName = `saboot-migration-v8-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const legacy = new Dexie(dbName);
    legacy.version(7).stores({
      orders: '++id, awb, orderId, sku, courier, marketplace, batchId, createdAt',
      batches: 'id, createdAt',
      recordings:
        '++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace, sha256, operatorId, supervisorStatus, sealId',
      claims:
        '++id, awb, status, marketplace, deadlineAt, returnScanAt, filedAt, resolvedAt, claimKitGeneratedAt',
      license_state: 'key',
      usage_counters: 'date',
      settings: 'key',
      vault: 'key',
      media_cache: 'id, savedAt',
      returnVideos:
        '++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial, sha256, sealMatchStatus',
      checklistResults: '++id, returnVideoId, awb, stepId, completed, timestamp',
      operators: '++id, name, role, active, createdAt',
      cancelledAwbs: 'awb, addedAt',
      skuCosts: 'sku, updatedAt'
    });
    await legacy.open();

    await legacy.table('cancelledAwbs').put({
      awb: 'HOLD-77',
      reason: 'Cancelled',
      addedAt: 1735200000000
    });
    legacy.close();

    const upgraded = new SabootDB(dbName);
    await upgraded.open();
    expect(await upgraded.cancelledAwbs.count()).toBe(1);

    await upgraded.skuLocations.put({
      sku: 'TEE-BLK-L',
      rackBin: 'B-04',
      expectedGrams: 220,
      updatedAt: Date.now()
    });
    await upgraded.rtoPincodes.put({
      pincode: '110001',
      note: 'Frequent RTO',
      addedAt: Date.now()
    });

    expect((await upgraded.skuLocations.get('TEE-BLK-L'))?.rackBin).toBe('B-04');
    expect((await upgraded.rtoPincodes.get('110001'))?.note).toBe('Frequent RTO');

    upgraded.close();
    await Dexie.delete(dbName);
  });
});
