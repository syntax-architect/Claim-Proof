/* SABOOT Suite — Volumetric Weight Divisor Config & Overcharge Calculator.
 * Per AGENTS.md Rule 9, all carrier volumetric divisors and billing slab rules
 * are marked UNVERIFIED until confirmed against the seller's live courier rate card.
 */

export const DEFAULT_VOLUMETRIC_DIVISOR = 5000;
export const DEFAULT_BILLING_SLAB_GRAMS = 500;
export const VOLUMETRIC_STATUS_LABEL = 'UNVERIFIED - check your carrier rate card';

export interface VolumetricInput {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualGrams: number;
  billedGrams: number;
  divisor?: number;
  /** Carrier billing slab rounding step in grams (default 500g, UNVERIFIED). */
  billingSlabGrams?: number;
  /** Carrier rate per billing slab in integer paise (Rule 8). No default guess. */
  ratePerSlabPaise?: number;
  /** @deprecated Use `ratePerSlabPaise`. Retained for backwards compatibility. */
  ratePer500gPaise?: number;
}

export interface VolumetricAuditResult {
  divisor: number;
  divisorStatus: 'UNVERIFIED';
  billingSlabGrams: number;
  billingSlabStatus: 'UNVERIFIED';
  volumetricGrams: number;
  actualGrams: number;
  /** @deprecated Alias for `rawChargeableGrams`. */
  chargeableGrams: number;
  rawChargeableGrams: number;
  expectedBilledSlabGrams: number;
  actualBilledSlabGrams: number;
  overchargedSlabs: number;
  billedGrams: number;
  overchargeGrams: number;
  /** True when raw billedGrams > rawChargeableGrams, but both round to the same billing slab (₹0). */
  sameSlabDifference: boolean;
  /** True only when billed weight crosses into a higher billing slab (`overchargedSlabs > 0`). */
  isOvercharged: boolean;
  ratePerSlabPaise: number;
  estimatedOverchargePaise: number;
  summary: string;
}

export function computeVolumetricAudit(input: VolumetricInput): VolumetricAuditResult {
  const divisor =
    Number.isFinite(input.divisor) && (input.divisor ?? 0) > 0
      ? Math.round(input.divisor!)
      : DEFAULT_VOLUMETRIC_DIVISOR;

  const billingSlabGrams =
    Number.isFinite(input.billingSlabGrams) && (input.billingSlabGrams ?? 0) > 0
      ? Math.round(input.billingSlabGrams!)
      : DEFAULT_BILLING_SLAB_GRAMS;

  const ratePerSlabPaise = Math.max(
    0,
    Math.round(Number(input.ratePerSlabPaise ?? input.ratePer500gPaise ?? 0) || 0)
  );

  const l = Math.max(0, Number(input.lengthCm) || 0);
  const w = Math.max(0, Number(input.widthCm) || 0);
  const h = Math.max(0, Number(input.heightCm) || 0);
  const actualGrams = Math.max(0, Math.round(Number(input.actualGrams) || 0));
  const billedGrams = Math.max(0, Math.round(Number(input.billedGrams) || 0));

  // Formula: Math.ceil((L × W × H cm³ / divisor) * 1000) grams
  const volumetricGrams = Math.ceil(((l * w * h) / divisor) * 1000);
  const rawChargeableGrams = Math.max(actualGrams, volumetricGrams);
  const expectedBilledSlabGrams =
    Math.ceil(rawChargeableGrams / billingSlabGrams) * billingSlabGrams;
  const actualBilledSlabGrams = Math.ceil(billedGrams / billingSlabGrams) * billingSlabGrams;
  const overchargedSlabs = Math.max(
    0,
    (actualBilledSlabGrams - expectedBilledSlabGrams) / billingSlabGrams
  );
  const overchargeGrams = Math.max(0, billedGrams - rawChargeableGrams);
  const sameSlabDifference = overchargeGrams > 0 && overchargedSlabs === 0;
  const isOvercharged = overchargedSlabs > 0;
  const estimatedOverchargePaise = overchargedSlabs * ratePerSlabPaise;

  let summary: string;
  if (isOvercharged) {
    summary = `Overcharged by ${overchargedSlabs} slab${overchargedSlabs === 1 ? '' : 's'} (${expectedBilledSlabGrams}g expected slab vs ${actualBilledSlabGrams}g billed slab; raw ${rawChargeableGrams}g vs ${billedGrams}g; divisor ${divisor} & ${billingSlabGrams}g slab UNVERIFIED).`;
  } else if (sameSlabDifference) {
    summary = `Raw difference of ${overchargeGrams}g falls inside the same ${billingSlabGrams}g billing slab (${expectedBilledSlabGrams}g) — ₹0 slab overcharge. Do not file a weight dispute (divisor ${divisor} & ${billingSlabGrams}g slab UNVERIFIED).`;
  } else {
    summary = `Billing matches expected ${billingSlabGrams}g slab (${expectedBilledSlabGrams}g expected vs ${actualBilledSlabGrams}g billed; divisor ${divisor} & ${billingSlabGrams}g slab UNVERIFIED).`;
  }

  return {
    divisor,
    divisorStatus: 'UNVERIFIED',
    billingSlabGrams,
    billingSlabStatus: 'UNVERIFIED',
    volumetricGrams,
    actualGrams,
    chargeableGrams: rawChargeableGrams,
    rawChargeableGrams,
    expectedBilledSlabGrams,
    actualBilledSlabGrams,
    overchargedSlabs,
    billedGrams,
    overchargeGrams,
    sameSlabDifference,
    isOvercharged,
    ratePerSlabPaise,
    estimatedOverchargePaise,
    summary
  };
}
