/* SABOOT Suite — Local High-RTO 6-Digit Pincode Watchlist.
 * Strictly on-device seller watchlist (zero shared third-party data).
 */

import { parseCsvRows } from './settlementReconciliation';
import type { RtoPincodeEntry } from '../types';

export function isValidIndianPincode(raw: string): boolean {
  return /^[1-9]\d{5}$/.test(raw.trim());
}

export function parseRtoPincodesInput(rawText: string, now: number = Date.now()): RtoPincodeEntry[] {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (!trimmed) return [];

  const map = new Map<string, RtoPincodeEntry>();
  const rows = parseCsvRows(trimmed);
  const safeRows = Array.isArray(rows) ? rows : [];
  const headers = Array.isArray(safeRows[0])
    ? safeRows[0].map((h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''))
    : [];
  const pinIdx = headers.findIndex((h) => h.includes('pin') || h.includes('zip'));
  const noteIdx = headers.findIndex((h) => h.includes('note') || h.includes('reason'));

  if (pinIdx !== -1 && safeRows.length > 1) {
    for (let i = 1; i < safeRows.length; i++) {
      const row = safeRows[i];
      if (!Array.isArray(row)) continue;
      const pin = String(row[pinIdx] ?? '').trim();
      if (!isValidIndianPincode(pin)) continue;
      const note = (noteIdx >= 0 ? String(row[noteIdx] ?? '') : '').trim() || 'High-RTO pincode';
      map.set(pin, { pincode: pin, note, addedAt: now });
    }
    return Array.from(map.values());
  }

  for (const token of trimmed.split(/[\r\n,;\t ]+/)) {
    const pin = token.trim();
    if (isValidIndianPincode(pin)) {
      map.set(pin, { pincode: pin, note: 'High-RTO pincode', addedAt: now });
    }
  }
  return Array.from(map.values());
}

export function matchWatchedPincode(
  text: string,
  watched: RtoPincodeEntry[]
): RtoPincodeEntry | null {
  const safeWatched = Array.isArray(watched) ? watched : [];
  if (!text || safeWatched.length === 0) return null;
  const set = new Map(safeWatched.map((w) => [w.pincode, w]));
  const matches = text.match(/\b[1-9]\d{5}\b/g) ?? [];
  for (const pin of matches) {
    const hit = set.get(pin);
    if (hit) return hit;
  }
  return null;
}
