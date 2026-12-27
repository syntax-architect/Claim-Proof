/* Full All-Table Local Database Backup & Validated Merge Restore (Dexie v8).
 *
 * Explicitly EXCLUDES:
 * - `vault` directory handles (non-serializable OS handles)
 * - `media_cache` binary video/photo blobs
 * - `license_state` and any raw JWT/secret/token settings keys
 *
 * RULE 11: Never deletes user vault videos or overwrites newer local records.
 */

import { db } from '../db/schema';
import type {
  CancelledAwbEntry,
  ChecklistResultRow,
  ClaimItem,
  DailyUsage,
  LabelBatchSummary,
  OperatorProfile,
  RecordingMeta,
  ReturnVideoMeta,
  RtoPincodeEntry,
  SkuCostEntry,
  SkuLocationEntry,
  StoredOrder
} from '../types';

export const BACKUP_SCHEMA_VERSION = 8;
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024; // 50 MB safety limit

const AUTO_INCREMENT_TABLES = new Set<BackupTableName>([
  'orders',
  'recordings',
  'returnVideos',
  'checklistResults',
  'claims',
  'operators'
]);

function toNonNegInt(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
}

export const BACKUP_TABLE_NAMES = [
  'orders',
  'batches',
  'recordings',
  'returnVideos',
  'checklistResults',
  'claims',
  'usage_counters',
  'operators',
  'cancelledAwbs',
  'skuCosts',
  'skuLocations',
  'rtoPincodes',
  'settings'
] as const;

export type BackupTableName = (typeof BACKUP_TABLE_NAMES)[number];

export interface SafeSettingRow {
  key: string;
  value: unknown;
}

export interface SabootBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  orders: StoredOrder[];
  batches: LabelBatchSummary[];
  recordings: RecordingMeta[];
  returnVideos: ReturnVideoMeta[];
  checklistResults: ChecklistResultRow[];
  claims: ClaimItem[];
  usage_counters: DailyUsage[];
  operators: OperatorProfile[];
  cancelledAwbs: CancelledAwbEntry[];
  skuCosts: SkuCostEntry[];
  skuLocations: SkuLocationEntry[];
  rtoPincodes: RtoPincodeEntry[];
  settings: SafeSettingRow[];
}

export type BackupValidationResult =
  | {
      ok: true;
      data: SabootBackupPayload;
      counts: Record<BackupTableName, number>;
      totalRecords: number;
    }
  | {
      ok: false;
      error: string;
    };

export interface BackupRestoreResult {
  inserted: number;
  updated: number;
  skippedNewer: number;
  counts: Record<BackupTableName, number>;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const UNSAFE_SETTING_KEY_RE = /vault|license|jwt|token|secret|password|keypair/i;

function isSafeSettingKey(key: string): boolean {
  return typeof key === 'string' && key.length > 0 && !UNSAFE_SETTING_KEY_RE.test(key);
}

function hasPrototypePollution(value: unknown, depth = 0): boolean {
  if (depth > 16) return true;
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasPrototypePollution(item, depth + 1)) return true;
    }
    return false;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasPrototypePollution(obj[key], depth + 1)) return true;
  }
  return false;
}

/**
 * Builds a complete Dexie v8 backup payload containing all user-data tables
 * while excluding vault handles, media_cache binary blobs, and license JWTs.
 */
export async function buildFullBackupPayload(): Promise<SabootBackupPayload> {
  const [
    orders,
    batches,
    recordings,
    returnVideos,
    checklistResults,
    claims,
    usage_counters,
    operators,
    cancelledAwbs,
    skuCosts,
    skuLocations,
    rtoPincodes,
    rawSettings
  ] = await Promise.all([
    db.orders.toArray(),
    db.batches.toArray(),
    db.recordings.toArray(),
    db.returnVideos.toArray(),
    db.checklistResults.toArray(),
    db.claims.toArray(),
    db.usage_counters.toArray(),
    db.operators.toArray(),
    db.cancelledAwbs.toArray(),
    db.skuCosts.toArray(),
    db.skuLocations.toArray(),
    db.rtoPincodes.toArray(),
    db.settings.toArray()
  ]);

  const settings = rawSettings.filter((row) => isSafeSettingKey(row.key));

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    orders,
    batches,
    recordings,
    returnVideos,
    checklistResults,
    claims,
    usage_counters,
    operators,
    cancelledAwbs,
    skuCosts,
    skuLocations,
    rtoPincodes,
    settings
  };
}

/**
 * Validates raw JSON text for a SABOOT backup file.
 * Rejects malformed JSON, unsupported schema versions, invalid table shapes,
 * and prototype-pollution keys with plain-language actionable error messages.
 */
export function parseAndValidateBackup(rawJson: string): BackupValidationResult {
  if (!rawJson || !rawJson.trim()) {
    return {
      ok: false,
      error: 'The selected backup file is empty. Please choose a valid SABOOT JSON backup file.'
    };
  }
  if (rawJson.length > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error:
        'Backup file exceeds the 50 MB safety limit. Please make sure you selected a SABOOT JSON backup (not a video file).'
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'Could not read this file as JSON. Please select an unmodified SABOOT backup (.json).'
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Invalid backup format. Please export a fresh backup from Settings and try again.'
    };
  }

  if (hasPrototypePollution(parsed)) {
    return {
      ok: false,
      error:
        'Backup rejected for security reasons (unexpected unsafe keys detected). Please export a fresh backup from SABOOT.'
    };
  }

  const obj = parsed as Record<string, unknown>;

  // Accept schemaVersion 1..8 (or legacy backups omitting schemaVersion); reject explicit null/invalid
  const rawVersion = obj.schemaVersion === undefined ? 1 : obj.schemaVersion;
  if (
    typeof rawVersion !== 'number' ||
    !Number.isInteger(rawVersion) ||
    rawVersion < 1 ||
    rawVersion > BACKUP_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error: `Unsupported backup schema version (${String(rawVersion)}). Please update SABOOT or select a compatible backup.`
    };
  }

  // Backward-compatibility alias for legacy backups that used `usage` instead of `usage_counters`
  const usageRows = Array.isArray(obj.usage_counters)
    ? obj.usage_counters
    : Array.isArray(obj.usage)
      ? obj.usage
      : [];

  const normalized: SabootBackupPayload = {
    schemaVersion: rawVersion,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    orders: [],
    batches: [],
    recordings: [],
    returnVideos: [],
    checklistResults: [],
    claims: [],
    usage_counters: usageRows as DailyUsage[],
    operators: [],
    cancelledAwbs: [],
    skuCosts: [],
    skuLocations: [],
    rtoPincodes: [],
    settings: []
  };

  for (const table of BACKUP_TABLE_NAMES) {
    if (table === 'usage_counters') continue;
    const rawTable = obj[table];
    if (rawTable === undefined) {
      continue;
    }
    if (!Array.isArray(rawTable)) {
      return {
        ok: false,
        error: `Backup table "${table}" is invalid or corrupted. Please choose a valid SABOOT backup file.`
      };
    }
    if (table === 'settings') {
      normalized.settings = (rawTable as SafeSettingRow[]).filter(
        (row) => row && typeof row === 'object' && !Array.isArray(row) && isSafeSettingKey(row.key)
      );
    } else {
      (normalized[table] as unknown[]) = rawTable.filter(
        (row) => row !== null && typeof row === 'object' && !Array.isArray(row)
      );
    }
  }

  const counts = {} as Record<BackupTableName, number>;
  let totalRecords = 0;
  for (const table of BACKUP_TABLE_NAMES) {
    const len = normalized[table].length;
    counts[table] = len;
    totalRecords += len;
  }

  return { ok: true, data: normalized, counts, totalRecords };
}

function getRecordTimestamp(row: unknown): number {
  if (!row || typeof row !== 'object') return 0;
  const r = row as Record<string, unknown>;
  const candidates = [
    r.updatedAt,
    r.endedAt,
    r.startedAt,
    r.resolvedAt,
    r.filedAt,
    r.returnScanAt,
    r.addedAt,
    r.timestamp,
    r.createdAt,
    r.lastSeenAt
  ];
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  return 0;
}

const TABLE_PRIMARY_KEYS: Record<BackupTableName, string> = {
  orders: 'id',
  batches: 'id',
  recordings: 'id',
  returnVideos: 'id',
  checklistResults: 'id',
  claims: 'id',
  usage_counters: 'date',
  operators: 'id',
  cancelledAwbs: 'awb',
  skuCosts: 'sku',
  skuLocations: 'sku',
  rtoPincodes: 'pincode',
  settings: 'key'
};

function stripAutoIncrementId(row: Record<string, unknown>): Record<string, unknown> {
  const { id: _drop, ...rest } = row;
  void _drop;
  return rest;
}

function normalizeKeyPart(value: unknown): string {
  return value === undefined || value === null ? '' : String(value).trim();
}

function getNaturalBusinessKeys(
  tableName: BackupTableName,
  row: Record<string, unknown>
): string[] {
  switch (tableName) {
    case 'orders': {
      const awb = normalizeKeyPart(row.awb);
      if (!awb) return [];
      const keys: string[] = [];
      const createdAt = normalizeKeyPart(row.createdAt);
      if (createdAt) keys.push(`awb_created:${awb}|${createdAt}`);
      const orderId = normalizeKeyPart(row.orderId);
      if (orderId) keys.push(`awb_order:${awb}|${orderId}`);
      return keys;
    }
    case 'recordings':
    case 'returnVideos': {
      const awb = normalizeKeyPart(row.awb);
      if (!awb) return [];
      const recType = normalizeKeyPart(row.type) || (tableName === 'returnVideos' ? 'return' : '');
      const startedAt = normalizeKeyPart(row.startedAt);
      return [`rec:${awb}|${recType}|${startedAt}`];
    }
    case 'checklistResults': {
      const awb = normalizeKeyPart(row.awb);
      const stepId = normalizeKeyPart(row.stepId);
      const ts = normalizeKeyPart(row.timestamp);
      if (!awb || !stepId) return [];
      return [`chk:${awb}|${stepId}|${ts}`];
    }
    case 'claims': {
      const awb = normalizeKeyPart(row.awb);
      const returnScanAt = normalizeKeyPart(row.returnScanAt);
      if (!awb) return [];
      return [`claim:${awb}|${returnScanAt}`];
    }
    case 'operators': {
      const name = normalizeKeyPart(row.name).toLowerCase();
      if (!name) return [];
      return [`op:${name}`];
    }
    default:
      return [];
  }
}

/**
 * Non-destructively merges a validated backup into Dexie v8.
 * Existing records with equal or newer timestamps are NEVER overwritten.
 *
 * For auto-increment tables, NEVER match or overwrite by raw integer `id`
 * (which collides across browsers/PCs). Instead, match by natural business keys
 * and strip `id` on insert so Dexie allocates a fresh non-colliding ID.
 */
export async function restoreBackupMerge(data: SabootBackupPayload): Promise<BackupRestoreResult> {
  let inserted = 0;
  let updated = 0;
  let skippedNewer = 0;
  const counts = {} as Record<BackupTableName, number>;
  for (const name of BACKUP_TABLE_NAMES) counts[name] = 0;

  const tables = BACKUP_TABLE_NAMES.map((name) => db.table(name));

  await db.transaction('rw', tables, async () => {
    for (const tableName of BACKUP_TABLE_NAMES) {
      const rows = data[tableName];
      if (!Array.isArray(rows) || rows.length === 0) continue;

      const table = db.table(tableName);
      const pk = TABLE_PRIMARY_KEYS[tableName];

      // Auto-increment tables: index existing rows by natural business keys (never raw `id`)
      if (AUTO_INCREMENT_TABLES.has(tableName)) {
        const existingRows = await table.toArray();
        const existingByNaturalKey = new Map<string, Record<string, unknown>>();
        for (const existingRow of existingRows) {
          if (!existingRow || typeof existingRow !== 'object') continue;
          const rec = existingRow as Record<string, unknown>;
          for (const nk of getNaturalBusinessKeys(tableName, rec)) {
            if (!existingByNaturalKey.has(nk)) {
              existingByNaturalKey.set(nk, rec);
            }
          }
        }

        for (const incoming of rows) {
          if (!incoming || typeof incoming !== 'object') continue;
          const incomingObj = incoming as unknown as Record<string, unknown>;
          const naturalKeys = getNaturalBusinessKeys(tableName, incomingObj);

          let matchedExisting: Record<string, unknown> | undefined;
          for (const nk of naturalKeys) {
            const hit = existingByNaturalKey.get(nk);
            if (hit) {
              matchedExisting = hit;
              break;
            }
          }

          if (!matchedExisting) {
            const rowWithoutId = stripAutoIncrementId(incomingObj);
            const assignedId = await table.add(rowWithoutId);
            const stored = { ...rowWithoutId, id: assignedId };
            for (const nk of naturalKeys) {
              existingByNaturalKey.set(nk, stored);
            }
            inserted += 1;
            counts[tableName] += 1;
            continue;
          }

          const existingTs = getRecordTimestamp(matchedExisting);
          const incomingTs = getRecordTimestamp(incomingObj);

          if (incomingTs > existingTs && matchedExisting.id !== undefined) {
            const preserved = { ...stripAutoIncrementId(incomingObj), id: matchedExisting.id };
            await table.put(preserved);
            for (const nk of naturalKeys) {
              existingByNaturalKey.set(nk, preserved);
            }
            updated += 1;
            counts[tableName] += 1;
          } else {
            skippedNewer += 1;
          }
        }
        continue;
      }

      for (const incoming of rows) {
        if (!incoming || typeof incoming !== 'object') continue;
        const incomingObj = incoming as unknown as Record<string, unknown>;

        if (tableName === 'settings' && !isSafeSettingKey(String(incomingObj.key ?? ''))) {
          continue;
        }

        const keyVal = incomingObj[pk];
        if (keyVal === undefined || keyVal === null) {
          skippedNewer += 1;
          continue;
        }

        const existing = await table.get(keyVal as string | number);
        if (!existing) {
          await table.put(incoming);
          inserted += 1;
          counts[tableName] += 1;
          continue;
        }

        if (tableName === 'usage_counters') {
          const ex = existing as DailyUsage;
          const inc = incoming as DailyUsage;
          const exLabels = toNonNegInt(ex.labelsCropped);
          const exAwbs = toNonNegInt(ex.awbsRecorded);
          const exLastSeen = toNonNegInt(ex.lastSeenAt);
          const merged: DailyUsage = {
            date: ex.date,
            labelsCropped: Math.max(exLabels, toNonNegInt(inc.labelsCropped)),
            awbsRecorded: Math.max(exAwbs, toNonNegInt(inc.awbsRecorded)),
            lastSeenAt: Math.max(exLastSeen, toNonNegInt(inc.lastSeenAt))
          };
          if (
            merged.labelsCropped !== exLabels ||
            merged.awbsRecorded !== exAwbs ||
            merged.lastSeenAt !== exLastSeen
          ) {
            await table.put(merged);
            updated += 1;
            counts[tableName] += 1;
          } else {
            skippedNewer += 1;
          }
          continue;
        }

        // Preserve existing onboarding_state unless incoming explicitly carries a newer timestamp
        const existingTs = getRecordTimestamp(existing);
        const incomingTs = getRecordTimestamp(incoming);
        if (tableName === 'settings' && keyVal === 'onboarding_state' && incomingTs <= existingTs) {
          skippedNewer += 1;
          continue;
        }

        if (incomingTs > existingTs) {
          await table.put(incoming);
          updated += 1;
          counts[tableName] += 1;
        } else {
          skippedNewer += 1;
        }
      }
    }
  });

  return { inserted, updated, skippedNewer, counts };
}
