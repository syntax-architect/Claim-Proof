/* SABOOT Suite — Local-Only Marketplace Settlement CSV Reconciliation.
 * Parses seller settlement CSVs (Meesho, Flipkart, Amazon, custom) entirely in
 * browser memory with zero bank logins or cloud uploads. All currency math uses
 * strictly integer paise (Rule 8).
 */

import type { ClaimItem, RecordingMeta, StoredOrder } from '../types';

export type DiscrepancyType =
  | 'unpaid_dispatch'
  | 'returned_not_received'
  | 'negative_payout'
  | 'short_payout';

export interface ParsedSettlementRow {
  awb: string;
  orderId: string;
  status: string;
  netPayoutPaise: number;
  isReturn: boolean;
  rawLine: number;
}

export interface ReconciliationFinding {
  id: string;
  type: DiscrepancyType;
  awb: string;
  orderId: string;
  sku: string;
  marketplace: string;
  expectedPaise: number;
  settledPaise: number;
  gapPaise: number;
  detail: string;
  nextStep: string;
}

export interface ReconciliationSummary {
  totalRows: number;
  matchedCount: number;
  totalSettledPaise: number;
  totalGapPaise: number;
  findings: ReconciliationFinding[];
  warnings: string[];
}

/**
 * Minimal RFC 4180 CSV parser supporting quoted fields, embedded commas, and escaped quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

/** Parses rupee strings like "₹1,234.50", "-450", "Rs. 899" strictly into integer paise. */
export function parseRupeesToPaise(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
  if (!/^[+-]?\d+(?:\.\d{1,4})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100);
}

function findCol(headers: string[], candidates: string[]): number {
  const lower = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const cand of candidates) {
    const idx = lower.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parses a marketplace settlement CSV into normalized rows.
 */
export function parseSettlementCsv(csvText: string): {
  rows: ParsedSettlementRow[];
  warnings: string[];
} {
  const rawRows = parseCsvRows(csvText);
  if (rawRows.length < 2) {
    return {
      rows: [],
      warnings: ['CSV file has no data rows. Check that it includes a header row and at least one order.']
    };
  }

  const headers = rawRows[0];
  const awbIdx = findCol(headers, ['awb', 'tracking', 'waybill', 'shipmentid']);
  const orderIdx = findCol(headers, ['orderid', 'suborderno', 'orderno', 'order']);
  const statusIdx = findCol(headers, ['status', 'orderstatus', 'type', 'event']);
  const payoutIdx = findCol(headers, [
    'netpayout',
    'settlementamount',
    'finalsettlement',
    'payout',
    'netamount',
    'amount'
  ]);

  if (awbIdx === -1 && orderIdx === -1) {
    return {
      rows: [],
      warnings: [
        'Could not locate an AWB / Tracking or Order ID column. Rename the column header and upload again.'
      ]
    };
  }
  if (payoutIdx === -1) {
    return {
      rows: [],
      warnings: [
        'Could not locate a Net Payout / Settlement Amount column. Ensure the sheet has payout values.'
      ]
    };
  }

  const rows: ParsedSettlementRow[] = [];
  const warnings: string[] = [];

  for (let i = 1; i < rawRows.length; i++) {
    const cols = rawRows[i];
    const awb = (awbIdx >= 0 ? cols[awbIdx] : '')?.trim().toUpperCase() || '';
    const orderId = (orderIdx >= 0 ? cols[orderIdx] : '')?.trim().toUpperCase() || '';
    if (!awb && !orderId) continue;

    const status = (statusIdx >= 0 ? cols[statusIdx] : '')?.trim() || '';
    const payoutRaw = cols[payoutIdx] ?? '';
    const netPayoutPaise = parseRupeesToPaise(payoutRaw);

    if (netPayoutPaise === null) {
      warnings.push(`Row ${i + 1}: skipped invalid payout "${payoutRaw}".`);
      continue;
    }

    const isReturn = /rto|return|refund|reverse|cancelled/i.test(status);
    rows.push({
      awb,
      orderId,
      status,
      netPayoutPaise,
      isReturn,
      rawLine: i + 1
    });
  }

  return { rows, warnings };
}

/**
 * Reconciles parsed settlement rows against local IndexedDB orders, recordings, and claims.
 */
export function reconcileSettlements(
  settlementRows: ParsedSettlementRow[],
  orders: StoredOrder[],
  recordings: RecordingMeta[],
  claims: ClaimItem[] = [],
  shortPayoutTolerancePaise = 2000 // ₹20 tolerance for minor fee rounding
): ReconciliationSummary {
  const claimAwbs = new Set(claims.map((c) => c.awb.toUpperCase()));
  const returnRecAwbs = new Set(
    recordings.filter((r) => r.type === 'return').map((r) => r.awb.toUpperCase())
  );
  const dispatchMap = new Map<string, RecordingMeta>();
  for (const r of recordings) {
    if (r.type === 'dispatch' && r.awb) {
      dispatchMap.set(r.awb.toUpperCase(), r);
    }
  }

  const settledByAwb = new Map<string, ParsedSettlementRow[]>();
  const settledByOrder = new Map<string, ParsedSettlementRow[]>();
  let totalSettledPaise = 0;

  for (const row of settlementRows) {
    totalSettledPaise += row.netPayoutPaise;
    if (row.awb) {
      const list = settledByAwb.get(row.awb) ?? [];
      list.push(row);
      settledByAwb.set(row.awb, list);
    }
    if (row.orderId) {
      const list = settledByOrder.get(row.orderId) ?? [];
      list.push(row);
      settledByOrder.set(row.orderId, list);
    }
  }

  const findings: ReconciliationFinding[] = [];
  let matchedCount = 0;

  // 1. Check local orders against settlement CSV
  const checkedAwbs = new Set<string>();
  for (const order of orders) {
    const awb = (order.awb || '').toUpperCase();
    const ord = (order.orderId || '').toUpperCase();
    if (!awb || checkedAwbs.has(awb)) continue;
    checkedAwbs.add(awb);

    const rows = settledByAwb.get(awb) ?? (ord ? settledByOrder.get(ord) : undefined) ?? [];
    const expectedPaise =
      typeof order.invoiceTotal === 'number' && Number.isFinite(order.invoiceTotal)
        ? Math.round(order.invoiceTotal * 100)
        : 0;

    if (rows.length === 0) {
      if (dispatchMap.has(awb)) {
        findings.push({
          id: `unpaid-${awb}`,
          type: 'unpaid_dispatch',
          awb,
          orderId: order.orderId,
          sku: order.sku,
          marketplace: order.marketplace,
          expectedPaise,
          settledPaise: 0,
          gapPaise: expectedPaise,
          detail: 'Dispatched video recorded, but AWB does not appear in this settlement CSV.',
          nextStep: 'Check payout cycle date in your seller panel or file a missing-payment ticket.'
        });
      }
      continue;
    }

    matchedCount++;
    const netSum = rows.reduce((s, r) => s + r.netPayoutPaise, 0);
    const hasReturn = rows.some((r) => r.isReturn);

    if (hasReturn && !returnRecAwbs.has(awb) && !claimAwbs.has(awb)) {
      findings.push({
        id: `rtn-missing-${awb}`,
        type: 'returned_not_received',
        awb,
        orderId: order.orderId,
        sku: order.sku,
        marketplace: order.marketplace,
        expectedPaise,
        settledPaise: netSum,
        gapPaise: Math.max(0, expectedPaise - Math.max(0, netSum)),
        detail: 'Marked returned/RTO in settlement sheet with no return unboxing video on device.',
        nextStep: 'Verify physical receipt in your warehouse; if missing, raise an RTO non-receipt claim.'
      });
    } else if (netSum < 0) {
      findings.push({
        id: `neg-${awb}`,
        type: 'negative_payout',
        awb,
        orderId: order.orderId,
        sku: order.sku,
        marketplace: order.marketplace,
        expectedPaise,
        settledPaise: netSum,
        gapPaise: Math.abs(netSum),
        detail: 'Negative net settlement payout (penalty or excess deduction exceeded order value).',
        nextStep: 'Audit weight charges & return penalties in your seller panel settlement breakup.'
      });
    } else if (
      !hasReturn &&
      expectedPaise > 0 &&
      expectedPaise - netSum > shortPayoutTolerancePaise
    ) {
      findings.push({
        id: `short-${awb}`,
        type: 'short_payout',
        awb,
        orderId: order.orderId,
        sku: order.sku,
        marketplace: order.marketplace,
        expectedPaise,
        settledPaise: netSum,
        gapPaise: expectedPaise - netSum,
        detail: 'Settled payout is below invoice value beyond normal rounding tolerance.',
        nextStep: 'Review commission slab & shipping weight fee charged for this order.'
      });
    }
  }

  // 2. Also surface negative payouts even for AWBs not present in local orders
  for (const row of settlementRows) {
    const key = row.awb || row.orderId;
    if (!key || checkedAwbs.has(key)) continue;
    if (row.netPayoutPaise < 0) {
      findings.push({
        id: `neg-ext-${key}-${row.rawLine}`,
        type: 'negative_payout',
        awb: row.awb || key,
        orderId: row.orderId,
        sku: '—',
        marketplace: 'Unknown',
        expectedPaise: 0,
        settledPaise: row.netPayoutPaise,
        gapPaise: Math.abs(row.netPayoutPaise),
        detail: `Negative settlement row (CSV line ${row.rawLine}).`,
        nextStep: 'Inspect fee/weight deduction inside your marketplace settlement report.'
      });
    }
  }

  const totalGapPaise = findings.reduce((s, f) => s + f.gapPaise, 0);

  return {
    totalRows: settlementRows.length,
    matchedCount,
    totalSettledPaise,
    totalGapPaise,
    findings,
    warnings: []
  };
}
