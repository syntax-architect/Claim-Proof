import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import {
  BACKUP_SCHEMA_VERSION,
  BACKUP_TABLE_NAMES,
  buildFullBackupPayload,
  parseAndValidateBackup,
  restoreBackupMerge
} from '../services/backupService';
import {
  AUTO_PERSIST_STORAGE_KEY,
  checkLowDiskWarning,
  ensurePersistentStorageAfterFirstSave
} from '../services/storageHealth';

describe('All-table backup, validated merge restore & storage protection', () => {
  beforeEach(async () => {
    localStorage.clear();
    await Promise.all([
      db.orders.clear(),
      db.batches.clear(),
      db.recordings.clear(),
      db.returnVideos.clear(),
      db.checklistResults.clear(),
      db.claims.clear(),
      db.usage_counters.clear(),
      db.operators.clear(),
      db.cancelledAwbs.clear(),
      db.skuCosts.clear(),
      db.skuLocations.clear(),
      db.rtoPincodes.clear(),
      db.settings.clear(),
      db.media_cache.clear(),
      db.license_state.clear()
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('exports all 13 Dexie v8 tables while excluding vault handles, media_cache blobs & license JWTs', async () => {
    const now = Date.UTC(2026, 11, 27, 4, 30, 0);
    await db.orders.add({
      sourceFile: 'sample.pdf',
      page: 1,
      invoiceTotal: 499,
      contentBox: { x: 0, y: 0, w: 288, h: 432 },
      awb: 'AWB-BK-1',
      orderId: 'ORD-BK-1',
      sku: 'SKU-1',
      size: 'M',
      color: 'Black',
      qty: 2,
      courier: 'Valmo',
      marketplace: 'Meesho',
      batchId: 'BATCH-1',
      createdAt: now
    });
    await db.batches.put({
      id: 'BATCH-1',
      createdAt: now,
      files: ['sample.pdf'],
      labelCount: 2,
      cropPreset: '4x6',
      valmoPlusAsValmo: false
    });
    await db.recordings.add({
      awb: 'AWB-BK-1',
      orderId: 'ORD-BK-1',
      sku: 'SKU-1',
      size: 'M',
      qty: 2,
      courier: 'Valmo',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: now,
      endedAt: now + 10_000,
      durationSec: 10,
      videoMime: 'video/mp4',
      videoBytes: 5000,
      photoBytes: 1000,
      photoCollage: true,
      vaultPath: '2026-12-27/Dispatch/AWB-BK-1',
      demo: false,
      flagged: false
    });
    await db.returnVideos.add({
      awb: 'AWB-BK-1',
      orderId: 'ORD-BK-1',
      sku: 'SKU-1',
      size: 'M',
      qty: 2,
      courier: 'Valmo',
      marketplace: 'Meesho',
      condition: 'damaged',
      startedAt: now + 20_000,
      endedAt: now + 30_000,
      durationSec: 10,
      videoMime: 'video/mp4',
      videoBytes: 4000,
      vaultPath: '2026-12-27/Return/AWB-BK-1',
      partial: false,
      checklistCompletedCount: 6,
      checklistTotalCount: 6,
      demo: false
    });
    await db.checklistResults.add({
      returnVideoId: 1,
      awb: 'AWB-BK-1',
      stepId: 'show_label',
      stepOrder: 1,
      title: 'Show label',
      completed: true,
      timestamp: now + 22_000
    });
    await db.claims.add({
      awb: 'AWB-BK-1',
      orderId: 'ORD-BK-1',
      marketplace: 'Meesho',
      courier: 'Valmo',
      sku: 'SKU-1',
      qty: 2,
      flagReason: 'Damaged',
      notes: 'Torn box',
      returnScanAt: now + 20_000,
      deadlineAt: now + 168 * 3_600_000,
      status: 'pending',
      disputeText: ''
    });
    await db.usage_counters.put({
      date: '2026-12-27',
      labelsCropped: 7,
      awbsRecorded: 2,
      lastSeenAt: now
    });
    await db.operators.add({
      name: 'Ravi',
      role: 'operator',
      pinHash: 'pbkdf2-v1$abc',
      pinSalt: 'salt123',
      active: true,
      createdAt: now
    });
    await db.cancelledAwbs.put({ awb: 'CANCEL-1', reason: 'Cancelled', addedAt: now });
    await db.skuCosts.put({
      sku: 'SKU-1',
      cogsPaise: 25000,
      packagingPaise: 1500,
      adsPaise: 1000,
      updatedAt: now
    });
    await db.skuLocations.put({
      sku: 'SKU-1',
      rackBin: 'A-01',
      expectedGrams: 350,
      updatedAt: now
    });
    await db.rtoPincodes.put({ pincode: '110001', note: 'High RTO', addedAt: now });
    await db.settings.bulkPut([
      { key: 'voice_enabled', value: true },
      { key: 'vault_dir', value: { fake: 'handle' } },
      { key: 'license_jwt_raw', value: 'eyJ.secret.jwt' }
    ]);
    await db.media_cache.put({
      id: 1,
      video: new Blob(['binary'], { type: 'video/mp4' }),
      savedAt: now
    });

    const payload = await buildFullBackupPayload();
    expect(payload.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    for (const table of BACKUP_TABLE_NAMES) {
      expect(payload[table].length).toBe(1);
    }
    expect(payload.settings[0].key).toBe('voice_enabled');

    // Clear all IndexedDB tables and restore
    const json = JSON.stringify(payload);
    await Promise.all(BACKUP_TABLE_NAMES.map((t) => db.table(t).clear()));
    expect(await db.orders.count()).toBe(0);

    const validated = parseAndValidateBackup(json);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    expect(validated.totalRecords).toBe(13);

    const res = await restoreBackupMerge(validated.data);
    expect(res.inserted).toBe(13);
    for (const table of BACKUP_TABLE_NAMES) {
      expect(await db.table(table).count()).toBe(1);
    }
    // Unsafe keys must never be restored
    expect(await db.settings.get('vault_dir')).toBeUndefined();
    expect(await db.settings.get('license_jwt_raw')).toBeUndefined();
  });

  it('merges non-destructively and preserves newer local records', async () => {
    const olderTs = Date.UTC(2026, 11, 20);
    const newerTs = Date.UTC(2026, 11, 27);

    await db.skuCosts.put({
      sku: 'SKU-KEEP-NEW',
      cogsPaise: 50000,
      packagingPaise: 2000,
      adsPaise: 500,
      updatedAt: newerTs
    });

    const backupJson = JSON.stringify({
      schemaVersion: 8,
      exportedAt: new Date(olderTs).toISOString(),
      skuCosts: [
        {
          sku: 'SKU-KEEP-NEW',
          cogsPaise: 10000,
          packagingPaise: 1000,
          adsPaise: 0,
          updatedAt: olderTs
        },
        {
          sku: 'SKU-ADD-NEW',
          cogsPaise: 30000,
          packagingPaise: 1500,
          adsPaise: 500,
          updatedAt: olderTs
        }
      ]
    });

    const validated = parseAndValidateBackup(backupJson);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const result = await restoreBackupMerge(validated.data);
    expect(result.inserted).toBe(1);
    expect(result.skippedNewer).toBe(1);

    const kept = await db.skuCosts.get('SKU-KEEP-NEW');
    expect(kept?.cogsPaise).toBe(50000);
    expect(await db.skuCosts.get('SKU-ADD-NEW')).toBeDefined();
  });

  it('rejects malformed JSON, unsupported schema versions, and prototype-pollution keys', () => {
    expect(parseAndValidateBackup('{bad json').ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ schemaVersion: 999 })).ok).toBe(false);
    expect(parseAndValidateBackup(JSON.stringify({ schemaVersion: null })).ok).toBe(false);
    const polluted = '{"schemaVersion":8,"orders":[{"__proto__":{"polluted":true}}]}';
    expect(parseAndValidateBackup(polluted).ok).toBe(false);
    // Reject non-object entries inflating counts
    const withGarbage = parseAndValidateBackup(
      JSON.stringify({ schemaVersion: 8, orders: [null, 123, 'bad', { id: 1 }] })
    );
    expect(withGarbage.ok).toBe(true);
    if (withGarbage.ok) {
      expect(withGarbage.counts.orders).toBe(1);
    }
    // Reject excessively nested JSON (>16 levels) to prevent __proto__ bypass
    let deep = '{"a":1}';
    for (let i = 0; i < 20; i++) deep = `{"x":${deep}}`;
    expect(parseAndValidateBackup(`{"schemaVersion":8,"orders":[${deep}]}`).ok).toBe(false);
  });

  it('skips missing primary keys on non-auto-increment tables and guards NaN usage_counters', async () => {
    await db.usage_counters.put({
      date: '2026-12-27',
      labelsCropped: 5,
      awbsRecorded: 2,
      lastSeenAt: 1000
    });
    const validated = parseAndValidateBackup(
      JSON.stringify({
        schemaVersion: 8,
        settings: [{ value: 'missing-key' }],
        usage_counters: [{ date: '2026-12-27', labelsCropped: 'bad', awbsRecorded: -5, lastSeenAt: 500 }]
      })
    );
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const res = await restoreBackupMerge(validated.data);
    expect(res.skippedNewer).toBeGreaterThanOrEqual(1);
    const usage = await db.usage_counters.get('2026-12-27');
    expect(usage?.labelsCropped).toBe(5);
    expect(usage?.awbsRecorded).toBe(2);
  });

  it('auto-requests persistent storage once after first save and skips subsequent calls', async () => {
    const persistMock = vi.fn().mockResolvedValue(true);
    const persistedMock = vi.fn().mockResolvedValue(false);
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persist: persistMock,
        persisted: persistedMock,
        estimate: vi.fn().mockResolvedValue({ usage: 100, quota: 1000 })
      }
    });

    const first = await ensurePersistentStorageAfterFirstSave();
    expect(first).toBe('granted');
    expect(persistMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(AUTO_PERSIST_STORAGE_KEY)).toBe('granted');

    const second = await ensurePersistentStorageAfterFirstSave();
    expect(second).toBe('skipped');
    expect(persistMock).toHaveBeenCalledTimes(1);
  });

  it('flags low disk warning when remaining quota < 200 MB or > 90% full', async () => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        estimate: vi.fn().mockResolvedValue({
          usage: 950 * 1024 * 1024,
          quota: 1000 * 1024 * 1024
        }),
        persisted: vi.fn().mockResolvedValue(true)
      }
    });

    const low = await checkLowDiskWarning();
    expect(low.lowDisk).toBe(true);
    expect(low.usedPercent).toBe(95);
    expect(low.remainingBytes).toBe(50 * 1024 * 1024);

    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        estimate: vi.fn().mockResolvedValue({
          usage: 100 * 1024 * 1024,
          quota: 5000 * 1024 * 1024
        }),
        persisted: vi.fn().mockResolvedValue(true)
      }
    });

    const healthy = await checkLowDiskWarning();
    expect(healthy.lowDisk).toBe(false);
  });

  it('prevents auto-increment id collisions by matching natural business keys and stripping incoming id', async () => {
    const oldTs = Date.UTC(2026, 11, 20, 10, 0, 0);
    const newTs = Date.UTC(2026, 11, 27, 10, 0, 0);

    // Seed local DB where id=1 belongs to AWB_NEW
    await db.orders.put({
      id: 1,
      sourceFile: 'new.pdf',
      page: 1,
      invoiceTotal: 599,
      contentBox: { x: 0, y: 0, w: 288, h: 432 },
      awb: 'AWB_NEW',
      orderId: 'ORD_NEW',
      sku: 'SKU_NEW',
      size: 'L',
      color: 'Blue',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      batchId: 'B_NEW',
      createdAt: newTs
    });

    await db.settings.put({
      key: 'onboarding_state',
      value: { completed: true, updatedAt: newTs }
    });

    // Restore backup from another PC where id=1 belongs to AWB_OLD
    const validated = parseAndValidateBackup(
      JSON.stringify({
        schemaVersion: 8,
        exportedAt: new Date(oldTs).toISOString(),
        orders: [
          {
            id: 1,
            sourceFile: 'old.pdf',
            page: 1,
            invoiceTotal: 299,
            contentBox: { x: 0, y: 0, w: 288, h: 432 },
            awb: 'AWB_OLD',
            orderId: 'ORD_OLD',
            sku: 'SKU_OLD',
            size: 'S',
            color: 'Red',
            qty: 1,
            courier: 'Valmo',
            marketplace: 'Meesho',
            batchId: 'B_OLD',
            createdAt: oldTs
          }
        ],
        settings: [
          { key: 'onboarding_state', value: { completed: false, updatedAt: oldTs } },
          { key: 'locale', value: 'hi' }
        ]
      })
    );
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const result = await restoreBackupMerge(validated.data);
    expect(result.inserted).toBe(2); // AWB_OLD order + locale setting

    const orders = await db.orders.toArray();
    expect(orders).toHaveLength(2);
    const awbs = orders.map((o) => o.awb).sort();
    expect(awbs).toEqual(['AWB_NEW', 'AWB_OLD']);
    expect((await db.orders.get(1))?.awb).toBe('AWB_NEW');

    // onboarding_state must not be wiped by an older backup
    const onboarding = await db.settings.get('onboarding_state');
    expect((onboarding?.value as { completed?: boolean })?.completed).toBe(true);
    expect((await db.settings.get('locale'))?.value).toBe('hi');
  });
});
