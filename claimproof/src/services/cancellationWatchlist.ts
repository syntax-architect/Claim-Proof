/* SABOOT Suite — Post-Print Cancellation & Hold AWB Watchlist.
 * Stops packers from shipping orders that were cancelled or refunded AFTER
 * shipping labels were already printed. Pure local Dexie storage, <1ms check.
 */

import { db } from '../db/schema';
import { assertPlanFeature } from './licenseService';
import { parseCsvRows } from './settlementReconciliation';
import type { CancelledAwbEntry } from '../types';

/**
 * Parses pasted newline/comma-separated AWB lists OR marketplace cancellation CSVs.
 * Supports headers like `AWB`, `Tracking`, `Order ID`, and optional `Reason`.
 */
export function parseCancellationInput(rawText: string, now: number = Date.now()): CancelledAwbEntry[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const entries = new Map<string, CancelledAwbEntry>();
  const lines = parseCsvRows(trimmed);
  if (lines.length === 0) return [];

  const AWB_HEADERS = new Set([
    'awb',
    'awbno',
    'awbnumber',
    'awbid',
    'tracking',
    'trackingno',
    'trackingnumber',
    'trackingid',
    'waybill',
    'waybillno',
    'waybillnumber',
    'airwaybill'
  ]);
  const REASON_HEADERS = new Set(['reason', 'status', 'note', 'notes', 'remark', 'remarks']);
  const headerLower = lines[0].map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const awbCol = headerLower.findIndex((h) => AWB_HEADERS.has(h));
  const reasonCol = headerLower.findIndex((h) => REASON_HEADERS.has(h));
  const hasHeader = awbCol !== -1 && lines.length > 1;

  if (hasHeader) {
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i];
      const awb = (cols[awbCol] || '').trim().toUpperCase();
      if (!awb || awb.length < 4) continue;
      const reason = (reasonCol >= 0 ? cols[reasonCol] : '')?.trim() || 'Cancelled after label print';
      entries.set(awb, { awb, reason, addedAt: now });
    }
    return Array.from(entries.values());
  }

  // Plain pasted list: split by whitespace, commas, semicolons, or newlines
  for (const token of trimmed.split(/[\r\n,;\t ]+/)) {
    const awb = token.trim().toUpperCase();
    if (awb.length >= 4) {
      entries.set(awb, { awb, reason: 'Cancelled / Hold after print', addedAt: now });
    }
  }
  return Array.from(entries.values());
}

export async function addCancelledAwbs(entries: CancelledAwbEntry[]): Promise<number> {
  await assertPlanFeature('cancellationWatchlist');
  if (entries.length === 0) return 0;
  await db.cancelledAwbs.bulkPut(entries);
  return entries.length;
}

export async function findCancelledAwb(rawAwb: string): Promise<CancelledAwbEntry | null> {
  const code = rawAwb.trim().toUpperCase();
  if (!code) return null;
  try {
    const row = await db.cancelledAwbs.get(code);
    return row ?? null;
  } catch {
    return null;
  }
}

export async function removeCancelledAwb(awb: string): Promise<void> {
  await db.cancelledAwbs.delete(awb.trim().toUpperCase());
}
