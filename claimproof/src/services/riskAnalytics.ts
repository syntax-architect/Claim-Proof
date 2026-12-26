/* SABOOT Suite — Local High-Return SKU & Courier Risk Analytics.
 * Computes strictly from on-device IndexedDB records (zero cloud sharing,
 * zero fabricated benchmarks). Helps sellers catch bleeding SKUs and couriers.
 */

import { compareParcelWeights } from './weighingScale';
import { compareSealIds } from './packingVerification';
import type { ClaimItem, RecordingMeta } from '../types';

export interface SkuRiskRow {
  sku: string;
  dispatches: number;
  claims: number;
  claimRatePct: number;
  totalClaimedPaise: number;
  topReason: string;
}

export interface CourierRiskRow {
  courier: string;
  dispatches: number;
  claims: number;
  claimRatePct: number;
  weightMismatches: number;
  sealMismatches: number;
}

export interface RiskAnalyticsReport {
  totalDispatches: number;
  totalClaims: number;
  topRiskSkus: SkuRiskRow[];
  courierLeaderboard: CourierRiskRow[];
}

export function computeRiskAnalytics(
  recordings: RecordingMeta[],
  claims: ClaimItem[]
): RiskAnalyticsReport {
  const dispatches = recordings.filter((r) => r.type === 'dispatch');
  const returnsByAwb = new Map<string, RecordingMeta>();
  for (const r of recordings) {
    if (r.type === 'return' && r.awb) {
      returnsByAwb.set(r.awb.toUpperCase(), r);
    }
  }

  // SKU aggregation
  const skuMap = new Map<
    string,
    { dispatches: number; claims: number; claimedPaise: number; reasons: Map<string, number> }
  >();
  for (const d of dispatches) {
    const sku = (d.sku || 'UNSPECIFIED').trim().toUpperCase();
    const bucket = skuMap.get(sku) ?? {
      dispatches: 0,
      claims: 0,
      claimedPaise: 0,
      reasons: new Map()
    };
    bucket.dispatches += 1;
    skuMap.set(sku, bucket);
  }
  for (const c of claims) {
    const sku = (c.sku || 'UNSPECIFIED').trim().toUpperCase();
    const bucket = skuMap.get(sku) ?? {
      dispatches: 0,
      claims: 0,
      claimedPaise: 0,
      reasons: new Map()
    };
    bucket.claims += 1;
    bucket.claimedPaise += c.amountClaimedPaise ?? 0;
    bucket.reasons.set(c.flagReason, (bucket.reasons.get(c.flagReason) ?? 0) + 1);
    skuMap.set(sku, bucket);
  }

  const topRiskSkus: SkuRiskRow[] = Array.from(skuMap.entries())
    .filter(([, b]) => b.claims > 0)
    .map(([sku, b]) => {
      let topReason = '—';
      let maxCount = 0;
      for (const [reason, count] of b.reasons.entries()) {
        if (count > maxCount) {
          maxCount = count;
          topReason = reason;
        }
      }
      const denom = Math.max(b.dispatches, b.claims);
      return {
        sku,
        dispatches: b.dispatches,
        claims: b.claims,
        claimRatePct: denom > 0 ? Math.round((b.claims / denom) * 100) : 0,
        totalClaimedPaise: b.claimedPaise,
        topReason
      };
    })
    .sort((a, b) => b.claims - a.claims || b.totalClaimedPaise - a.totalClaimedPaise)
    .slice(0, 10);

  // Courier aggregation
  const courierMap = new Map<
    string,
    { dispatches: number; claims: number; weightMismatches: number; sealMismatches: number }
  >();
  for (const d of dispatches) {
    const courier = d.courier || 'Unknown';
    const b = courierMap.get(courier) ?? {
      dispatches: 0,
      claims: 0,
      weightMismatches: 0,
      sealMismatches: 0
    };
    b.dispatches += 1;
    const ret = returnsByAwb.get(d.awb.toUpperCase());
    if (ret) {
      if (compareParcelWeights(d.weightGrams, ret.weightGrams).status === 'mismatch') {
        b.weightMismatches += 1;
      }
      if (compareSealIds(d.sealId, ret.sealId) === 'mismatch') {
        b.sealMismatches += 1;
      }
    }
    courierMap.set(courier, b);
  }
  for (const c of claims) {
    const courier = c.courier || 'Unknown';
    const b = courierMap.get(courier) ?? {
      dispatches: 0,
      claims: 0,
      weightMismatches: 0,
      sealMismatches: 0
    };
    b.claims += 1;
    courierMap.set(courier, b);
  }

  const courierLeaderboard: CourierRiskRow[] = Array.from(courierMap.entries())
    .map(([courier, b]) => {
      const denom = Math.max(b.dispatches, b.claims);
      return {
        courier,
        dispatches: b.dispatches,
        claims: b.claims,
        claimRatePct: denom > 0 ? Math.round((b.claims / denom) * 100) : 0,
        weightMismatches: b.weightMismatches,
        sealMismatches: b.sealMismatches
      };
    })
    .sort((a, b) => b.claims - a.claims || b.weightMismatches - a.weightMismatches);

  return {
    totalDispatches: dispatches.length,
    totalClaims: claims.length,
    topRiskSkus,
    courierLeaderboard
  };
}
