/* SABOOT Suite — Item-Level Scan-to-Verify, IMEI/Serial & Security Seal Pairing.
 * Helps sellers defeat multi-quantity omissions, electronics IMEI swaps, and
 * inner tamper-seal replacements during Dispatch and Return Unboxing.
 */

import type { ItemScanEntry, SealMatchStatus } from '../types';

/**
 * Validates a 15-digit IMEI number using the standard ISO Luhn checksum algorithm.
 */
export function isValidImei(raw: string): boolean {
  const digits = raw.trim().replace(/[\s-]/g, '');
  if (!/^\d{15}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(digits[14 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/**
 * Classifies a scanned item/serial code and prevents duplicate serial/IMEI entries.
 */
export function classifyItemScan(raw: string): 'imei' | 'serial' | 'sku' {
  const clean = raw.trim();
  if (isValidImei(clean)) return 'imei';
  if (/^[A-Z0-9-]{10,}$/i.test(clean) && /\d/.test(clean) && /[A-Z]/i.test(clean)) {
    return 'serial';
  }
  return 'sku';
}

export interface AddItemScanResult {
  ok: boolean;
  reason?: 'empty' | 'duplicate_serial';
  entries: ItemScanEntry[];
  entry?: ItemScanEntry;
}

export function addItemScan(
  existing: ItemScanEntry[],
  rawCode: string,
  forcedKind?: 'sku' | 'imei' | 'serial',
  now: number = Date.now()
): AddItemScanResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, reason: 'empty', entries: existing };
  }

  const kind = forcedKind ?? classifyItemScan(code);
  if (
    (kind === 'imei' || kind === 'serial') &&
    existing.some((e) => e.code.toUpperCase() === code)
  ) {
    return { ok: false, reason: 'duplicate_serial', entries: existing };
  }

  const entry: ItemScanEntry = { code, kind, scannedAt: now };
  return {
    ok: true,
    entries: [...existing, entry],
    entry
  };
}

/**
 * Compares outbound tamper-evident security bag / tagloop seal ID against
 * the seal ID scanned on the incoming returned package.
 */
export function compareSealIds(
  dispatchSealId?: string | null,
  returnSealId?: string | null
): SealMatchStatus {
  const d = (dispatchSealId || '').trim().toUpperCase();
  const r = (returnSealId || '').trim().toUpperCase();
  if (!d || !r) return 'missing';
  return d === r ? 'match' : 'mismatch';
}
