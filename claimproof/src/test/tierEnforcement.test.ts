import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../db/schema';
import {
  FEATURE_REQUIRED_PLAN,
  FREE_TIER_LIMITS,
  planMeetsFeatureTier
} from '../config/plans';
import {
  FREE_ACTIVE_CLAIMS_LIMIT,
  FREE_AWBS_PER_DAY,
  FREE_CLAIM_KIT_TRIAL_LIMIT,
  FREE_LABELS_PER_DAY
} from '../lib/quota';
import {
  FeatureLockedError,
  assertPlanFeature,
  deactivateLicense,
  planHasFeature
} from '../services/licenseService';
import { LICENSE_ISSUER, LICENSE_JWT_KID } from '../lib/licenseKeys';

function b64url(obj: object): string {
  return btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('Tier enforcement & rebalanced Free quotas', () => {
  beforeEach(async () => {
    localStorage.clear();
    await deactivateLicense();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rebalances Free Forever quotas from a single source of truth', () => {
    expect(FREE_TIER_LIMITS).toEqual({
      labelsPerDay: null,
      videosPerDay: 5,
      sampleClaimPreviews: 1,
      trialClaimKits: 1,
      trialReturns: 1
    });
    expect(FREE_LABELS_PER_DAY).toBeNull();
    expect(FREE_AWBS_PER_DAY).toBe(5);
    expect(FREE_ACTIVE_CLAIMS_LIMIT).toBe(1);
    expect(FREE_CLAIM_KIT_TRIAL_LIMIT).toBe(1);
  });

  it('maps Phase 1–5 features to Starter, ClaimRadar Pro, and Warehouse tiers', () => {
    expect(FEATURE_REQUIRED_PLAN.smartLabelProPack).toBe('starter');
    expect(FEATURE_REQUIRED_PLAN.commandBarcodes).toBe('starter');
    expect(FEATURE_REQUIRED_PLAN.voiceCallouts).toBe('starter');
    expect(FEATURE_REQUIRED_PLAN.cancellationWatchlist).toBe('starter');

    expect(FEATURE_REQUIRED_PLAN.returnChecklist).toBe('claimradar');
    expect(FEATURE_REQUIRED_PLAN.sha256HashChain).toBe('claimradar');
    expect(FEATURE_REQUIRED_PLAN.bsaSection63Cert).toBe('claimradar');
    expect(FEATURE_REQUIRED_PLAN.settlementReconciliation).toBe('claimradar');
    expect(FEATURE_REQUIRED_PLAN.skuCogsPnl).toBe('claimradar');
    expect(FEATURE_REQUIRED_PLAN.volumetricWeight).toBe('claimradar');

    expect(FEATURE_REQUIRED_PLAN.dualCameraPip).toBe('warehouse');
    expect(FEATURE_REQUIRED_PLAN.weighingScale).toBe('warehouse');
    expect(FEATURE_REQUIRED_PLAN.operatorProfiles).toBe('warehouse');
    expect(FEATURE_REQUIRED_PLAN.handoverCustodyPdf).toBe('warehouse');
    expect(FEATURE_REQUIRED_PLAN.returnRestockQueue).toBe('warehouse');
    expect(FEATURE_REQUIRED_PLAN.sessionAuditLog).toBe('warehouse');
    expect(FEATURE_REQUIRED_PLAN.phoneCompanion).toBe('warehouse');

    expect(planMeetsFeatureTier('free', 'smartLabelProPack')).toBe(false);
    expect(planMeetsFeatureTier('starter', 'smartLabelProPack')).toBe(true);
    expect(planMeetsFeatureTier('starter', 'skuCogsPnl')).toBe(false);
    expect(planMeetsFeatureTier('claimradar', 'skuCogsPnl')).toBe(true);
    expect(planMeetsFeatureTier('claimradar', 'handoverCustodyPdf')).toBe(false);
    expect(planMeetsFeatureTier('warehouse', 'handoverCustodyPdf')).toBe(true);
  });

  it('assertPlanFeature fails closed with FeatureLockedError on Free and tampered DB rows', async () => {
    await expect(assertPlanFeature('smartLabelProPack')).rejects.toBeInstanceOf(
      FeatureLockedError
    );
    await expect(assertPlanFeature('skuCogsPnl')).rejects.toMatchObject({
      requiredPlan: 'claimradar'
    });
    await expect(assertPlanFeature('handoverCustodyPdf')).rejects.toMatchObject({
      requiredPlan: 'warehouse'
    });

    // Tampered DB state claiming warehouse without valid ES256 signature must still fail closed
    await db.license_state.put({
      key: 'active',
      value: {
        plan: 'warehouse',
        seats: 3,
        deviceFingerprint: 'fp-tampered',
        token: `${b64url({ alg: 'ES256', kid: LICENSE_JWT_KID })}.${b64url({
          iss: LICENSE_ISSUER,
          plan: 'warehouse',
          exp: Math.floor(Date.now() / 1000) + 3600
        })}.ZmFrZV9zaWc`
      }
    });
    vi.spyOn(crypto.subtle, 'importKey').mockResolvedValue({} as CryptoKey);
    vi.spyOn(crypto.subtle, 'verify').mockResolvedValue(false);

    await expect(assertPlanFeature('handoverCustodyPdf')).rejects.toBeInstanceOf(
      FeatureLockedError
    );
  });

  it('unlocks exact tier and lower tiers when active ES256 signature verifies', async () => {
    const token = `${b64url({ alg: 'ES256', kid: LICENSE_JWT_KID })}.${b64url({
      iss: LICENSE_ISSUER,
      plan: 'claimradar',
      cid: 'cust_pro_1',
      exp: Math.floor(Date.now() / 1000) + 3600
    })}.dmFsaWRfc2ln`;

    await db.license_state.put({
      key: 'active',
      value: {
        plan: 'claimradar',
        seats: 1,
        deviceFingerprint: 'fp-ok',
        token
      }
    });
    vi.spyOn(crypto.subtle, 'importKey').mockResolvedValue({} as CryptoKey);
    vi.spyOn(crypto.subtle, 'verify').mockResolvedValue(true);

    expect(planHasFeature('claimradar', 'smartLabelProPack')).toBe(true);
    expect(planHasFeature('claimradar', 'skuCogsPnl')).toBe(true);
    expect(planHasFeature('claimradar', 'handoverCustodyPdf')).toBe(false);

    await expect(assertPlanFeature('smartLabelProPack')).resolves.toBeUndefined();
    await expect(assertPlanFeature('skuCogsPnl')).resolves.toBeUndefined();
    await expect(assertPlanFeature('handoverCustodyPdf')).rejects.toBeInstanceOf(
      FeatureLockedError
    );
  });
});
