import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import * as licenseService from '../services/licenseService';
import {
  FREE_CLAIM_KIT_TRIAL_LIMIT,
  FREE_RETURN_TRIAL_LIMIT,
  checkReturnTrialQuota,
  consumeReturnTrial,
  getFreeReturnTrialsLeft,
  getReturnTrialUsed
} from '../lib/quota';

describe('Free Return Unboxing Mode trial (1 free return + 1 claim kit)', () => {
  beforeEach(async () => {
    await db.settings.clear();
    await db.license_state.clear();
    vi.restoreAllMocks();
    vi.spyOn(licenseService, 'getLicenseState').mockResolvedValue({
      plan: 'free',
      status: 'none',
      token: null
    } as never);
  });

  it('allows exactly 1 free return recording and 1 free claim kit without changing other limits', async () => {
    expect(FREE_RETURN_TRIAL_LIMIT).toBe(1);
    expect(FREE_CLAIM_KIT_TRIAL_LIMIT).toBe(1);

    // Before using: 1 free return left
    expect(await getReturnTrialUsed()).toBe(0);
    expect(await getFreeReturnTrialsLeft()).toBe(1);
    expect((await checkReturnTrialQuota()).allowed).toBe(true);

    // Consume 1st return trial
    const first = await consumeReturnTrial();
    expect(first.allowed).toBe(true);
    expect(first.used).toBe(0);
    expect(first.limit).toBe(1);

    // After using: 0 left, blocked -> show paywall
    expect(await getReturnTrialUsed()).toBe(1);
    expect(await getFreeReturnTrialsLeft()).toBe(0);
    expect((await checkReturnTrialQuota()).allowed).toBe(false);

    // 2nd attempt is denied and does not increment past 1
    const second = await consumeReturnTrial();
    expect(second.allowed).toBe(false);
    expect(await getReturnTrialUsed()).toBe(1);
  });

  it('persists used state across simulated page reloads (IndexedDB re-read)', async () => {
    await consumeReturnTrial();
    expect(await getFreeReturnTrialsLeft()).toBe(0);

    // Simulate reload by re-opening fresh handle check on same IndexedDB store
    const stored = await db.settings.get('return_unboxing_trial_used');
    expect(stored?.value).toBe(1);
    expect((await checkReturnTrialQuota()).allowed).toBe(false);
    expect(await getFreeReturnTrialsLeft()).toBe(0);
  });

  it('bypasses trial limit for paid plans', async () => {
    await consumeReturnTrial();
    vi.spyOn(licenseService, 'getLicenseState').mockResolvedValue({
      plan: 'claimradar',
      status: 'active',
      token: 'mock'
    } as never);

    expect((await checkReturnTrialQuota()).allowed).toBe(true);
    expect((await consumeReturnTrial()).allowed).toBe(true);
  });
});
