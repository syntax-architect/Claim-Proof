import Dexie, { type Table } from 'dexie';
import { BRAND } from '../config/brand';
import type {
  CancelledAwbEntry,
  ChecklistResultRow,
  ClaimItem,
  DailyUsage,
  LabelBatchSummary,
  LicenseState,
  OperatorProfile,
  RecordingMeta,
  ReturnVideoMeta,
  RtoPincodeEntry,
  SkuCostEntry,
  SkuLocationEntry,
  StoredOrder
} from '../types';

export interface KVRow<T = unknown> {
  key: string;
  value: T;
}

export interface MediaCacheRow {
  id: number;
  video?: Blob;
  photo?: Blob;
  byteSize?: number;
  savedAt: number;
}

const DB_STORES_V1 = {
  orders: '++id, awb, orderId, sku, courier, marketplace, batchId, createdAt',
  batches: 'id, createdAt',
  recordings: '++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace',
  claims: '++id, awb, status, marketplace, deadlineAt, returnScanAt',
  license_state: 'key',
  usage_counters: 'date',
  settings: 'key',
  vault: 'key',
  media_cache: 'id, savedAt'
};

const DB_STORES_V2 = {
  ...DB_STORES_V1,
  returnVideos: '++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial',
  checklistResults: '++id, returnVideoId, awb, stepId, completed, timestamp'
};

const DB_STORES_V3 = {
  ...DB_STORES_V2,
  claims: '++id, awb, status, marketplace, deadlineAt, returnScanAt, filedAt, resolvedAt'
};

const DB_STORES_V4 = {
  ...DB_STORES_V3,
  claims:
    '++id, awb, status, marketplace, deadlineAt, returnScanAt, filedAt, resolvedAt, claimKitGeneratedAt'
};

const DB_STORES_V5 = {
  ...DB_STORES_V4,
  recordings: '++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace, sha256',
  returnVideos:
    '++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial, sha256'
};

const DB_STORES_V6 = {
  ...DB_STORES_V5,
  recordings:
    '++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace, sha256, operatorId, supervisorStatus, sealId',
  returnVideos:
    '++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial, sha256, sealMatchStatus',
  operators: '++id, name, role, active, createdAt'
};

const DB_STORES_V7 = {
  ...DB_STORES_V6,
  cancelledAwbs: 'awb, addedAt',
  skuCosts: 'sku, updatedAt'
};

const DB_STORES_V8 = {
  ...DB_STORES_V7,
  skuLocations: 'sku, rackBin, updatedAt',
  rtoPincodes: 'pincode, addedAt'
};

export class SabootDB extends Dexie {
  /** SmartLabel SKU+ extracted labels (the AWB "memory" the recorder matches against). */
  orders!: Table<StoredOrder, number>;
  batches!: Table<LabelBatchSummary, string>;
  /** SABOOT AWB recordings metadata (sub-millisecond search by AWB / SKU / courier). */
  recordings!: Table<RecordingMeta, number>;
  /** Return unboxing guided videos linked to packing/claims. */
  returnVideos!: Table<ReturnVideoMeta, number>;
  /** Individual checklist step ticks & timestamp offsets for return unboxing. */
  checklistResults!: Table<ChecklistResultRow, number>;
  /** ClaimRadar flagged-return queue. */
  claims!: Table<ClaimItem, number>;
  license_state!: Table<KVRow<LicenseState>, string>;
  usage_counters!: Table<DailyUsage, string>;
  settings!: Table<KVRow, string>;
  /** Persisted File System Access handle for the on-disk vault. */
  vault!: Table<KVRow<FileSystemDirectoryHandle>, string>;
  /** Rolling blob cache so evidence can be replayed without touching the disk. */
  media_cache!: Table<MediaCacheRow, number>;
  /** Local warehouse operator profiles (zero-cloud, salted SHA-256 PINs). */
  operators!: Table<OperatorProfile, number>;
  /** Post-print cancelled / hold AWB watchlist for instant scan interception. */
  cancelledAwbs!: Table<CancelledAwbEntry, string>;
  /** Local SKU COGS, packaging & ads cost sheet (integer paise). */
  skuCosts!: Table<SkuCostEntry, string>;
  /** Warehouse SKU rack/bin location & expected single-unit weight map. */
  skuLocations!: Table<SkuLocationEntry, string>;
  /** Local high-RTO 6-digit pincode watchlist. */
  rtoPincodes!: Table<RtoPincodeEntry, string>;

  constructor(dbName: string = BRAND.dbName) {
    super(dbName);
    this.version(1).stores(DB_STORES_V1);
    this.version(2).stores(DB_STORES_V2);
    this.version(3)
      .stores(DB_STORES_V3)
      .upgrade(async (tx) => {
        await tx
          .table('claims')
          .toCollection()
          .modify((claim) => {
            if (claim.amountClaimedPaise === undefined) claim.amountClaimedPaise = 0;
            if (claim.amountRecoveredPaise === undefined) claim.amountRecoveredPaise = 0;
            if (!Array.isArray(claim.auditTrail)) claim.auditTrail = [];
            if (typeof claim.notes !== 'string') claim.notes = claim.notes || '';
            if (claim.status === 'pending' || claim.status === 'prepared') {
              claim.status = 'not_filed';
            } else if (claim.status === 'submitted') {
              claim.status = 'filed';
            }
          });
      });
    this.version(4)
      .stores(DB_STORES_V4)
      .upgrade(async (tx) => {
        await tx
          .table('claims')
          .toCollection()
          .modify((claim) => {
            if (claim.claimKitGeneratedAt === undefined) {
              claim.claimKitGeneratedAt = 0;
            }
          });
      });
    this.version(5)
      .stores(DB_STORES_V5)
      .upgrade(async (tx) => {
        await tx
          .table('recordings')
          .toCollection()
          .modify((rec) => {
            if (rec.sha256 === undefined) rec.sha256 = '';
            if (rec.prevHash === undefined) rec.prevHash = '';
            if (rec.dualCamera === undefined) rec.dualCamera = false;
          });
        await tx
          .table('returnVideos')
          .toCollection()
          .modify((rv) => {
            if (rv.sha256 === undefined) rv.sha256 = '';
            if (rv.prevHash === undefined) rv.prevHash = '';
          });
      });
    this.version(6)
      .stores(DB_STORES_V6)
      .upgrade(async (tx) => {
        await tx
          .table('recordings')
          .toCollection()
          .modify((rec) => {
            if (rec.supervisorStatus === undefined) rec.supervisorStatus = 'pending';
            if (!Array.isArray(rec.itemScans)) rec.itemScans = [];
          });
        await tx
          .table('returnVideos')
          .toCollection()
          .modify((rv) => {
            if (rv.sealMatchStatus === undefined) rv.sealMatchStatus = 'missing';
          });
      });
    this.version(7)
      .stores(DB_STORES_V7)
      .upgrade(async () => {
        // Additive schema: introduces cancelledAwbs and skuCosts without altering existing tables.
      });
    this.version(8)
      .stores(DB_STORES_V8)
      .upgrade(async () => {
        // Additive schema: introduces skuLocations and rtoPincodes without altering existing tables.
      });
  }
}

export const db = new SabootDB();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}

/**
 * Migrates legacy localStorage keys from `claimproof_*` to `saboot_*`
 * Preserves existing theme, last plan, and user settings seamlessly.
 */
export function migrateLocalStorage(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  let migrated = false;
  try {
    const keyMap: Record<string, string> = {
      [BRAND.storageKeys.legacyTheme]: BRAND.storageKeys.theme,
      [BRAND.storageKeys.legacyLastPlan]: BRAND.storageKeys.lastPlan,
      [BRAND.storageKeys.legacyVaultDirName]: BRAND.storageKeys.vaultDirName,
      claimproof_sw_updated: BRAND.storageKeys.swUpdated
    };

    for (const [oldKey, newKey] of Object.entries(keyMap)) {
      const val = localStorage.getItem(oldKey);
      if (val !== null && localStorage.getItem(newKey) === null) {
        localStorage.setItem(newKey, val);
        migrated = true;
      }
    }

    // Generic prefix migration for any other custom keys
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('claimproof_')) {
        const newK = k.replace(/^claimproof_/, 'saboot_');
        if (localStorage.getItem(newK) === null) {
          const v = localStorage.getItem(k);
          if (v !== null) {
            localStorage.setItem(newK, v);
            migrated = true;
          }
        }
      }
    }
  } catch (err) {
    console.warn('[migration] LocalStorage migration error:', err);
  }
  return migrated;
}

/**
 * Migrates IndexedDB data from legacy database ('claimproof') to new database ('saboot').
 * Preserves all orders, batches, recordings, claims, licenses, and media cache.
 */
export async function migrateLegacyClaimproofDb(): Promise<{
  migrated: boolean;
  counts: Record<string, number>;
}> {
  const counts: Record<string, number> = {};
  if (typeof window === 'undefined') return { migrated: false, counts };

  try {
    if (localStorage.getItem(BRAND.storageKeys.migratedFromClaimproof) === 'true') {
      return { migrated: false, counts };
    }
  } catch {
    /* ignore storage read errors */
  }

  try {
    const legacyExists = await Dexie.exists(BRAND.legacyDbName);
    if (!legacyExists) {
      return { migrated: false, counts };
    }

    // Open legacy DB without forcing version(1) so higher legacy schema versions do not throw VersionError
    const legacyDb = new Dexie(BRAND.legacyDbName);
    await legacyDb.open();

    const tableNames = Object.keys(DB_STORES_V1) as Array<keyof typeof DB_STORES_V1>;
    const legacyTableSet = new Set(legacyDb.tables.map((t) => t.name));
    let anyCopied = false;

    for (const name of tableNames) {
      if (!legacyTableSet.has(name)) {
        counts[name] = 0;
        continue;
      }
      const src = legacyDb.table(name);
      const dest = db.table(name);
      const rows = await src.toArray();
      if (rows && rows.length > 0) {
        const pk = dest.schema.primKey.name;
        const existingKeys = new Set<unknown>(await dest.toCollection().primaryKeys());
        const missingRows = pk
          ? rows.filter((row: Record<string, unknown>) => !existingKeys.has(row?.[pk]))
          : rows;
        if (missingRows.length > 0) {
          await dest.bulkPut(missingRows);
          counts[name] = missingRows.length;
          anyCopied = true;
        } else {
          counts[name] = 0;
        }
      } else {
        counts[name] = 0;
      }
    }

    legacyDb.close();

    try {
      localStorage.setItem(BRAND.storageKeys.migratedFromClaimproof, 'true');
    } catch {
      /* ignore */
    }

    return { migrated: anyCopied, counts };
  } catch (err) {
    console.warn('[migration] Legacy IndexedDB migration failed:', err);
    return { migrated: false, counts };
  }
}

// Hook migration into Dexie ready lifecycle so it runs before any caller queries
db.on('ready', async () => {
  await migrateLegacyClaimproofDb();
});

// Run localStorage migration on module import
migrateLocalStorage();
