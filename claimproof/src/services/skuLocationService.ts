/* SABOOT Suite — Warehouse SKU Rack/Bin Location & Expected Weight Map.
 * Enables walking-path picklist ordering and pre-seal USB scale mismatch checks
 * (catches missing units in multi-qty orders before the tape closes).
 */

import { parseCsvRows } from './settlementReconciliation';
import type { SkuLocationEntry } from '../types';

export function parseSkuLocationsCsv(rawText: string, now: number = Date.now()): SkuLocationEntry[] {
  const rows = parseCsvRows(typeof rawText === 'string' ? rawText : '');
  if (!Array.isArray(rows) || rows.length < 2 || !Array.isArray(rows[0])) return [];
  const headers = rows[0].map((h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const skuIdx = headers.findIndex((h) => h.includes('sku'));
  const binIdx = headers.findIndex((h) => h.includes('bin') || h.includes('rack') || h.includes('loc'));
  const wtIdx = headers.findIndex((h) => h.includes('weight') || h.includes('gram') || h === 'wt');
  if (skuIdx === -1) return [];

  const map = new Map<string, SkuLocationEntry>();
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!Array.isArray(cols)) continue;
    const sku = String(cols[skuIdx] ?? '').trim().toUpperCase();
    if (!sku) continue;
    const rackBin = (binIdx >= 0 ? cols[binIdx] : '')?.trim().toUpperCase() || '';
    const wtNum = Number((wtIdx >= 0 ? cols[wtIdx] : '')?.replace(/[^0-9.]/g, '') || 0);
    map.set(sku, {
      sku,
      rackBin,
      expectedGrams: Number.isFinite(wtNum) && wtNum > 0 ? Math.round(wtNum) : 0,
      updatedAt: now
    });
  }
  return Array.from(map.values());
}

export interface ExpectedWeightCheck {
  status: 'match' | 'underweight' | 'overweight' | 'unknown';
  expectedTotalGrams: number;
  actualGrams: number;
  deltaGrams: number;
}

/**
 * Checks measured parcel weight against expected SKU unit weight × qty.
 */
export function checkExpectedSkuWeight(
  actualGrams?: number | null,
  unitExpectedGrams?: number | null,
  qty = 1,
  toleranceGrams = 25
): ExpectedWeightCheck {
  const actual = Number(actualGrams) || 0;
  const unit = Number(unitExpectedGrams) || 0;
  const safeQty = Math.max(1, Math.round(qty || 1));
  if (actual <= 0 || unit <= 0) {
    return { status: 'unknown', expectedTotalGrams: 0, actualGrams: actual, deltaGrams: 0 };
  }
  const expectedTotal = Math.round(unit * safeQty);
  const delta = Math.round(actual - expectedTotal);
  if (Math.abs(delta) <= toleranceGrams) {
    return { status: 'match', expectedTotalGrams: expectedTotal, actualGrams: actual, deltaGrams: delta };
  }
  return {
    status: delta < 0 ? 'underweight' : 'overweight',
    expectedTotalGrams: expectedTotal,
    actualGrams: actual,
    deltaGrams: delta
  };
}
