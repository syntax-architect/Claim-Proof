/* SABOOT Suite — Return Condition Grading & Restock vs Quarantine Queue.
 * Classifies incoming returns into Ready to Restock, Quarantine/Defect, and
 * Dispute/Claim Evidence, exporting an Excel-ready UTF-8 BOM Restock CSV.
 */

import { formatIST, istDateKey } from '../lib/dateUtils';
import type { ReturnVideoMeta } from '../types';

export type RestockGradeBucket = 'restock' | 'quarantine' | 'dispute';

export interface RestockQueueSummary {
  restock: ReturnVideoMeta[];
  quarantine: ReturnVideoMeta[];
  dispute: ReturnVideoMeta[];
  total: number;
}

export function classifyReturnGrade(condition: ReturnVideoMeta['condition']): RestockGradeBucket {
  if (condition === 'good') return 'restock';
  if (condition === 'damaged' || condition === 'used_worn') return 'quarantine';
  return 'dispute';
}

export function buildRestockQueue(returnVideos: ReturnVideoMeta[]): RestockQueueSummary {
  const safeVideos = Array.isArray(returnVideos) ? returnVideos : [];
  const restock: ReturnVideoMeta[] = [];
  const quarantine: ReturnVideoMeta[] = [];
  const dispute: ReturnVideoMeta[] = [];

  for (const rv of safeVideos) {
    if (!rv) continue;
    const bucket = classifyReturnGrade(rv.condition);
    if (bucket === 'restock') restock.push(rv);
    else if (bucket === 'quarantine') quarantine.push(rv);
    else dispute.push(rv);
  }

  return { restock, quarantine, dispute, total: safeVideos.length };
}

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildRestockQueueCsv(summary: RestockQueueSummary): string {
  const headers = ['Grade', 'Condition', 'AWB', 'Order ID', 'SKU', 'Qty', 'Courier', 'Received (IST)', 'Seal Match'];
  const rows: string[] = [headers.join(',')];

  const append = (bucket: string, list: ReturnVideoMeta[]) => {
    const safeList = Array.isArray(list) ? list : [];
    for (const rv of safeList) {
      if (!rv) continue;
      rows.push(
        [
          bucket,
          rv.condition,
          rv.awb,
          rv.orderId,
          rv.sku,
          rv.qty,
          rv.courier,
          formatIST(rv.startedAt),
          rv.sealMatchStatus ?? 'missing'
        ]
          .map(csvCell)
          .join(',')
      );
    }
  };

  append('READY_TO_RESTOCK', summary?.restock ?? []);
  append('QUARANTINE', summary?.quarantine ?? []);
  append('DISPUTE', summary?.dispute ?? []);

  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

export function restockCsvFileName(now: number = Date.now()): string {
  return `SABOOT_Restock_Queue_${istDateKey(new Date(now))}.csv`;
}
