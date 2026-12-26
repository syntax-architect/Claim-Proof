/* SABOOT Suite — Volumetric Weight Divisor Config & Overcharge Calculator.
 * Per AGENTS.md Rule 9, all carrier volumetric divisors are marked UNVERIFIED
 * until confirmed against the seller's live courier rate card.
 */

export const DEFAULT_VOLUMETRIC_DIVISOR = 5000;
export const VOLUMETRIC_STATUS_LABEL = 'UNVERIFIED - check your carrier rate card';

export interface VolumetricInput {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualGrams: number;
  billedGrams: number;
  divisor?: number;
  /** Optional carrier rate per 500g slab in integer paise (Rule 8). */
  ratePer500gPaise?: number;
}

export interface VolumetricAuditResult {
  divisor: number;
  divisorStatus: 'UNVERIFIED';
  volumetricGrams: number;
  actualGrams: number;
  chargeableGrams: number;
  billedGrams: number;
  overchargeGrams: number;
  isOvercharged: boolean;
  estimatedOverchargePaise: number;
  summary: string;
}

export function computeVolumetricAudit(input: VolumetricInput): VolumetricAuditResult {
  const divisor =
    Number.isFinite(input.divisor) && (input.divisor ?? 0) > 0
      ? Math.round(input.divisor!)
      : DEFAULT_VOLUMETRIC_DIVISOR;

  const l = Math.max(0, Number(input.lengthCm) || 0);
  const w = Math.max(0, Number(input.widthCm) || 0);
  const h = Math.max(0, Number(input.heightCm) || 0);
  const actualGrams = Math.max(0, Math.round(Number(input.actualGrams) || 0));
  const billedGrams = Math.max(0, Math.round(Number(input.billedGrams) || 0));

  // Formula: (L × W × H cm³ / divisor) * 1000 grams
  const volumetricGrams = Math.round(((l * w * h) / divisor) * 1000);
  const chargeableGrams = Math.max(actualGrams, volumetricGrams);
  const overchargeGrams = Math.max(0, billedGrams - chargeableGrams);
  const isOvercharged = overchargeGrams > 0;

  let estimatedOverchargePaise = 0;
  if (isOvercharged && input.ratePer500gPaise && input.ratePer500gPaise > 0) {
    const billedSlabs = Math.ceil(billedGrams / 500);
    const expectedSlabs = Math.ceil(chargeableGrams / 500);
    estimatedOverchargePaise = Math.max(0, (billedSlabs - expectedSlabs) * Math.round(input.ratePer500gPaise));
  }

  const summary = isOvercharged
    ? `Overcharged by ${overchargeGrams}g (expected ${chargeableGrams}g, billed ${billedGrams}g; divisor ${divisor} UNVERIFIED).`
    : `Billing matches actual/volumetric weight (${chargeableGrams}g expected vs ${billedGrams}g billed; divisor ${divisor} UNVERIFIED).`;

  return {
    divisor,
    divisorStatus: 'UNVERIFIED',
    volumetricGrams,
    actualGrams,
    chargeableGrams,
    billedGrams,
    overchargeGrams,
    isOvercharged,
    estimatedOverchargePaise,
    summary
  };
}
