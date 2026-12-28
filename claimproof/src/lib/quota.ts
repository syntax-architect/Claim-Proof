/* Freemium quota engine — free tier limits, daily counters, consumables alert. */

import { db, getSetting, setSetting } from '../db/schema';
import { FREE_TIER_LIMITS } from '../config/plans';
import { checkMonotonicClock, getLicenseState } from '../services/licenseService';
import { istDateKey } from './dateUtils';
import type { DailyUsage, LicensePlan } from '../types';

/** null = unlimited free basic label cropping (4×6, 4×4, 4-per-A4). */
export const FREE_LABELS_PER_DAY: number | null = FREE_TIER_LIMITS.labelsPerDay;
export const FREE_AWBS_PER_DAY = FREE_TIER_LIMITS.videosPerDay;
export const FREE_ACTIVE_CLAIMS_LIMIT = FREE_TIER_LIMITS.sampleClaimPreviews;
export const FREE_CLAIM_KIT_TRIAL_LIMIT = FREE_TIER_LIMITS.trialClaimKits;
export const FREE_RETURN_TRIAL_LIMIT = FREE_TIER_LIMITS.trialReturns;
export const CONSUMABLES_THRESHOLD = 1500;

const CLAIM_KIT_TRIAL_KEY = 'claim_kit_trial_used';
const RETURN_TRIAL_KEY = 'return_unboxing_trial_used';

export interface QuotaCheck {
  allowed: boolean;
  used: number;
  limit: number | null;
}

export async function getLicensePlan(): Promise<LicensePlan> {
  const state = await getLicenseState();
  return state.plan;
}

async function getHighWaterUsageRow(): Promise<DailyUsage | undefined> {
  const rows = await db.usage_counters.toArray();
  if (rows.length === 0) return undefined;
  return rows.sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0) || b.date.localeCompare(a.date))[0];
}

function safeCount(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function getTodayUsage(): Promise<DailyUsage> {
  const latest = await getHighWaterUsageRow();
  const clock = checkMonotonicClock(latest?.lastSeenAt);
  // If clock rolled backward, refuse to reset to a fresh past-date bucket.
  const date = clock.rolledBack && latest ? latest.date : istDateKey(new Date(clock.effectiveNow));
  const row = await db.usage_counters.get(date);
  return {
    date,
    labelsCropped: safeCount(row?.labelsCropped),
    awbsRecorded: safeCount(row?.awbsRecorded),
    lastSeenAt: Math.max(safeCount(row?.lastSeenAt), clock.highWater)
  };
}

export async function addLabelsCropped(n: number): Promise<DailyUsage> {
  const delta = safeCount(n);
  return db.transaction('rw', [db.usage_counters, db.settings], async () => {
    const current = await getTodayUsage();
    const next: DailyUsage = {
      date: current.date,
      labelsCropped: current.labelsCropped + delta,
      awbsRecorded: current.awbsRecorded,
      lastSeenAt: current.lastSeenAt
    };
    await db.usage_counters.put(next);
    const cumulative = safeCount(await getSetting<number>('cumulative_labels', 0));
    await setSetting('cumulative_labels', cumulative + delta);
    return next;
  });
}

export async function addAwbsRecorded(): Promise<DailyUsage> {
  return db.transaction('rw', db.usage_counters, async () => {
    const current = await getTodayUsage();
    const next: DailyUsage = {
      date: current.date,
      labelsCropped: current.labelsCropped,
      awbsRecorded: current.awbsRecorded + 1,
      lastSeenAt: current.lastSeenAt
    };
    await db.usage_counters.put(next);
    return next;
  });
}

/** Can `additional` more labels be cropped right now? Standard cropping is Unlimited Free. */
export async function checkLabelQuota(additional: number): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  const usage = await getTodayUsage();
  if (plan !== 'free' || FREE_LABELS_PER_DAY === null) {
    return { allowed: true, used: usage.labelsCropped, limit: null };
  }
  return {
    allowed: usage.labelsCropped + additional <= FREE_LABELS_PER_DAY,
    used: usage.labelsCropped,
    limit: FREE_LABELS_PER_DAY
  };
}

/** Check whether an AWB recording slot is available WITHOUT consuming quota yet. */
export async function checkRecordingQuota(): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  const usage = await getTodayUsage();
  if (plan !== 'free') return { allowed: true, used: usage.awbsRecorded, limit: null };
  return {
    allowed: usage.awbsRecorded < FREE_AWBS_PER_DAY,
    used: usage.awbsRecorded,
    limit: FREE_AWBS_PER_DAY
  };
}

/** Consume one AWB recording slot atomically. Call BEFORE recording starts. */
export async function consumeRecordingQuota(): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  return db.transaction('rw', db.usage_counters, async () => {
    const usage = await getTodayUsage();
    if (plan !== 'free') return { allowed: true, used: usage.awbsRecorded, limit: null };
    const allowed = usage.awbsRecorded < FREE_AWBS_PER_DAY;
    if (allowed) {
      await db.usage_counters.put({
        date: usage.date,
        labelsCropped: usage.labelsCropped,
        awbsRecorded: usage.awbsRecorded + 1,
        lastSeenAt: usage.lastSeenAt
      });
    }
    return { allowed, used: usage.awbsRecorded, limit: FREE_AWBS_PER_DAY };
  });
}

export async function getCumulativeLabels(): Promise<number> {
  return getSetting<number>('cumulative_labels', 0);
}

/** Every 1,500 cropped labels → packing-supply reorder card. */
export function consumablesAlertDue(cumulative: number, lastShownAt: number): boolean {
  return cumulative >= CONSUMABLES_THRESHOLD && cumulative - lastShownAt >= CONSUMABLES_THRESHOLD;
}

export async function markConsumablesShown(cumulative: number): Promise<void> {
  await setSetting('consumables_last_shown', cumulative);
}

/** Check whether a Free-tier seller can track another active claim (max 2). */
export async function checkFreeClaimLimit(activeClaimCount: number): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  if (plan !== 'free') return { allowed: true, used: activeClaimCount, limit: null };
  return {
    allowed: activeClaimCount < FREE_ACTIVE_CLAIMS_LIMIT,
    used: activeClaimCount,
    limit: FREE_ACTIVE_CLAIMS_LIMIT
  };
}

/** Number of 1-Click Claim Kit trial exports already used on the Free tier. */
export async function getClaimKitTrialUsed(): Promise<number> {
  return getSetting<number>(CLAIM_KIT_TRIAL_KEY, 0);
}

/** Consume 1 Claim Kit trial export slot atomically for Free-tier users. Paid plans bypass. */
export async function consumeClaimKitTrial(): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  return db.transaction('rw', db.settings, async () => {
    const used = safeCount(await getSetting<number>(CLAIM_KIT_TRIAL_KEY, 0));
    if (plan !== 'free') return { allowed: true, used, limit: null };
    const allowed = used < FREE_CLAIM_KIT_TRIAL_LIMIT;
    if (allowed) {
      await setSetting(CLAIM_KIT_TRIAL_KEY, used + 1);
    }
    return { allowed, used, limit: FREE_CLAIM_KIT_TRIAL_LIMIT };
  });
}

/** Number of Return Unboxing trial recordings already used on the Free tier (persisted in IndexedDB). */
export async function getReturnTrialUsed(): Promise<number> {
  return safeCount(await getSetting<number>(RETURN_TRIAL_KEY, 0));
}

/** Remaining free Return Unboxing recordings (0 or 1). */
export async function getFreeReturnTrialsLeft(): Promise<number> {
  const used = await getReturnTrialUsed();
  return Math.max(0, FREE_RETURN_TRIAL_LIMIT - used);
}

/** Check whether a Free-tier seller can record their 1 free Return Unboxing video WITHOUT consuming it yet. */
export async function checkReturnTrialQuota(): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  const used = await getReturnTrialUsed();
  if (plan !== 'free') return { allowed: true, used, limit: null };
  return {
    allowed: used < FREE_RETURN_TRIAL_LIMIT,
    used,
    limit: FREE_RETURN_TRIAL_LIMIT
  };
}

/** Consume 1 Return Unboxing trial recording atomically for Free-tier users. Paid plans bypass. */
export async function consumeReturnTrial(): Promise<QuotaCheck> {
  const plan = await getLicensePlan();
  return db.transaction('rw', db.settings, async () => {
    const used = safeCount(await getSetting<number>(RETURN_TRIAL_KEY, 0));
    if (plan !== 'free') return { allowed: true, used, limit: null };
    const allowed = used < FREE_RETURN_TRIAL_LIMIT;
    if (allowed) {
      await setSetting(RETURN_TRIAL_KEY, used + 1);
    }
    return { allowed, used, limit: FREE_RETURN_TRIAL_LIMIT };
  });
}
