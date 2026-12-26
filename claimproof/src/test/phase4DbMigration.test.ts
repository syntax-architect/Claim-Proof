import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { SabootDB } from '../db/schema';

describe('Dexie v6 → v7 migration (cancelledAwbs & skuCosts)', () => {
  it('preserves existing v6 records while adding cancelledAwbs and skuCosts stores', async () => {
    const dbName = `saboot-migration-v7-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const legacy = new Dexie(dbName);
    legacy.version(6).stores({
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
      operators: '++id, name, role, active, createdAt'
    });
    await legacy.open();

    await legacy.table('operators').add({
      name: 'Kiran',
      role: 'operator',
      pinSalt: 'abcd',
      pinHash: 'f'.repeat(64),
      active: true,
      createdAt: 1735200000000
    });
    legacy.close();

    const upgraded = new SabootDB(dbName);
    await upgraded.open();

    expect(await upgraded.operators.count()).toBe(1);

    await upgraded.cancelledAwbs.put({
      awb: 'CANCEL123',
      reason: 'Buyer cancelled after print',
      addedAt: Date.now()
    });
    await upgraded.skuCosts.put({
      sku: 'KURTA-XL',
      cogsPaise: 25000,
      packagingPaise: 1500,
      adsPaise: 3000,
      updatedAt: Date.now()
    });

    expect((await upgraded.cancelledAwbs.get('CANCEL123'))?.reason).toContain('cancelled');
    expect((await upgraded.skuCosts.get('KURTA-XL'))?.cogsPaise).toBe(25000);

    upgraded.close();
    await Dexie.delete(dbName);
  });
});
