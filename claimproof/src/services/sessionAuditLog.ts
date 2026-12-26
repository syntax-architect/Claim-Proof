/* SABOOT Suite — Excel-Ready Daily Session Audit CSV Exporter (Zero-Dependency).
 * Outputs RFC 4180 CSV prefixed with UTF-8 BOM (\uFEFF) so Microsoft Excel opens
 * Hindi Devanagari text, ₹ symbols, and IST timestamps cleanly without mojibake.
 */

import { formatIST, istDateKey } from '../lib/dateUtils';
import { csvCell } from '../lib/utils';
import type { RecordingMeta } from '../types';

function escapeCsvCell(value: unknown): string {
  return csvCell(value);
}

export const SESSION_LOG_HEADERS = [
  'Date (IST)',
  'Start (IST)',
  'End (IST)',
  'Duration (s)',
  'Mode',
  'AWB',
  'Order ID',
  'SKU',
  'Qty',
  'Courier',
  'Marketplace',
  'Weight (g)',
  'Seal ID',
  'Item Scans',
  'Operator',
  'Supervisor Status',
  'Flagged',
  'Dual Camera',
  'SHA-256',
  'Prev Hash',
  'Vault Path'
] as const;

export function buildSessionAuditCsv(recordings: RecordingMeta[]): string {
  const safeRecordings = Array.isArray(recordings) ? recordings : [];
  const rows: string[] = [SESSION_LOG_HEADERS.map(escapeCsvCell).join(',')];

  const sorted = [...safeRecordings].sort((a, b) => (a?.startedAt || 0) - (b?.startedAt || 0));
  for (const r of sorted) {
    if (!r) continue;
    const itemScans = Array.isArray(r.itemScans) ? r.itemScans : [];
    rows.push(
      [
        istDateKey(new Date(r.startedAt)),
        formatIST(r.startedAt),
        formatIST(r.endedAt),
        r.durationSec,
        r.type === 'return' ? 'Return Unboxing' : 'Dispatch',
        r.awb,
        r.orderId,
        r.sku,
        r.qty,
        r.courier,
        r.marketplace,
        r.weightGrams ?? '',
        r.sealId ?? '',
        itemScans.map((s) => `${s.kind}:${s.code}`).join(' | '),
        r.operatorName ?? '',
        r.supervisorStatus ?? 'pending',
        r.flagged ? 'YES' : 'NO',
        r.dualCamera ? 'YES' : 'NO',
        r.sha256 ?? '',
        r.prevHash ?? '',
        r.vaultPath
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function buildSessionAuditFileName(now: number = Date.now()): string {
  return `SABOOT_Session_Log_${istDateKey(new Date(now))}.csv`;
}
