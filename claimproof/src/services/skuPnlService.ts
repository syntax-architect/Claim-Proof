/* SABOOT Suite — Local SKU COGS & True Net Profit P&L Service.
 * Computes per-SKU net profit strictly using integer paise (Rule 8) and
 * on-device data only (zero fake stats, zero cloud uploads).
 */

import type { ClaimItem, SkuCostEntry, StoredOrder } from '../types';

export interface SkuPnlRow {
  sku: string;
  unitsSold: number;
  grossRevenuePaise: number;
  cogsTotalPaise: number;
  packagingTotalPaise: number;
  adsTotalPaise: number;
  recoveredClaimsPaise: number;
  netProfitPaise: number;
  marginPct: number | null;
  hasCostProfile: boolean;
}

export interface SkuPnlSummary {
  rows: SkuPnlRow[];
  totalRevenuePaise: number;
  totalCostsPaise: number;
  totalRecoveredPaise: number;
  totalNetProfitPaise: number;
}

export function computeSkuPnl(
  skuCosts: SkuCostEntry[],
  orders: StoredOrder[],
  claims: ClaimItem[] = []
): SkuPnlSummary {
  const costMap = new Map<string, SkuCostEntry>();
  for (const c of skuCosts) {
    costMap.set(c.sku.trim().toUpperCase(), c);
  }

  const buckets = new Map<
    string,
    { units: number; revenuePaise: number; recoveredPaise: number }
  >();

  for (const o of orders) {
    const sku = (o.sku || '').trim().toUpperCase();
    if (!sku) continue;
    const b = buckets.get(sku) ?? { units: 0, revenuePaise: 0, recoveredPaise: 0 };
    const qty = Number.isFinite(o.qty) && o.qty > 0 ? Math.round(o.qty) : 1;
    b.units += qty;
    if (typeof o.invoiceTotal === 'number' && Number.isFinite(o.invoiceTotal) && o.invoiceTotal > 0) {
      b.revenuePaise += Math.round(o.invoiceTotal * 100);
    }
    buckets.set(sku, b);
  }

  for (const cl of claims) {
    const sku = (cl.sku || '').trim().toUpperCase();
    if (!sku) continue;
    const rec = cl.amountRecoveredPaise ?? 0;
    if (rec <= 0) continue;
    const b = buckets.get(sku) ?? { units: 0, revenuePaise: 0, recoveredPaise: 0 };
    b.recoveredPaise += Math.round(rec);
    buckets.set(sku, b);
  }

  const rows: SkuPnlRow[] = Array.from(buckets.entries())
    .map(([sku, b]) => {
      const cost = costMap.get(sku);
      const cogsTotalPaise = (cost?.cogsPaise ?? 0) * b.units;
      const packagingTotalPaise = (cost?.packagingPaise ?? 0) * b.units;
      const adsTotalPaise = (cost?.adsPaise ?? 0) * b.units;
      const totalCost = cogsTotalPaise + packagingTotalPaise + adsTotalPaise;
      const netProfitPaise = b.revenuePaise + b.recoveredPaise - totalCost;
      const effectiveRev = b.revenuePaise + b.recoveredPaise;
      const marginPct =
        cost && effectiveRev > 0 ? Math.round((netProfitPaise / effectiveRev) * 1000) / 10 : null;
      return {
        sku,
        unitsSold: b.units,
        grossRevenuePaise: b.revenuePaise,
        cogsTotalPaise,
        packagingTotalPaise,
        adsTotalPaise,
        recoveredClaimsPaise: b.recoveredPaise,
        netProfitPaise,
        marginPct,
        hasCostProfile: Boolean(cost)
      };
    })
    .sort((a, b) => b.grossRevenuePaise - a.grossRevenuePaise);

  const totalRevenuePaise = rows.reduce((s, r) => s + r.grossRevenuePaise, 0);
  const totalCostsPaise = rows.reduce(
    (s, r) => s + r.cogsTotalPaise + r.packagingTotalPaise + r.adsTotalPaise,
    0
  );
  const totalRecoveredPaise = rows.reduce((s, r) => s + r.recoveredClaimsPaise, 0);
  const totalNetProfitPaise = totalRevenuePaise + totalRecoveredPaise - totalCostsPaise;

  return { rows, totalRevenuePaise, totalCostsPaise, totalRecoveredPaise, totalNetProfitPaise };
}
