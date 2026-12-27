/* Real browser storage health & persistent storage protection (local-first, Rule 11).
 * Uses only standard Web Storage APIs (navigator.storage.estimate/persisted/persist)
 * and Service Worker state — zero fake metrics, zero network calls.
 */

export interface StorageHealthSnapshot {
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  usedPercent: number | null;
  persisted: boolean | null;
  offlineReady: boolean;
  checkedAt: number;
}

export async function getStorageHealth(): Promise<StorageHealthSnapshot> {
  const checkedAt = Date.now();
  const hasNavigator = typeof navigator !== 'undefined';
  const storage = hasNavigator ? navigator.storage : undefined;

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  let usedPercent: number | null = null;
  let persisted: boolean | null = null;

  if (storage?.estimate) {
    try {
      const est = await storage.estimate();
      if (typeof est.usage === 'number') usageBytes = est.usage;
      if (typeof est.quota === 'number' && est.quota > 0) {
        quotaBytes = est.quota;
        if (usageBytes !== null) {
          usedPercent = Math.min(100, Math.round((usageBytes / quotaBytes) * 1000) / 10);
        }
      }
    } catch {
      /* leave null when browser denies estimate */
    }
  }

  if (storage?.persisted) {
    try {
      persisted = await storage.persisted();
    } catch {
      persisted = null;
    }
  }

  let offlineReady = false;
  if (hasNavigator && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      offlineReady = Boolean(reg?.active);
    } catch {
      offlineReady = false;
    }
  }

  return {
    supported: Boolean(storage?.estimate || storage?.persisted),
    usageBytes,
    quotaBytes,
    usedPercent,
    persisted,
    offlineReady,
    checkedAt
  };
}

export async function requestPersistentStorage(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return 'unsupported';
  }
  try {
    const granted = await navigator.storage.persist();
    return granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export const AUTO_PERSIST_STORAGE_KEY = 'saboot_auto_persist_attempted';
export const LOW_DISK_THRESHOLD_BYTES = 200 * 1024 * 1024; // 200 MB
export const LOW_DISK_PERCENT_THRESHOLD = 90;

/**
 * Automatically requests persistent storage ONCE after the seller's first saved recording,
 * recording the attempt in localStorage so it never spams permission prompts.
 */
export async function ensurePersistentStorageAfterFirstSave(): Promise<
  'granted' | 'denied' | 'unsupported' | 'skipped'
> {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    if (localStorage.getItem(AUTO_PERSIST_STORAGE_KEY)) {
      return 'skipped';
    }
    if (navigator.storage?.persisted) {
      const already = await navigator.storage.persisted().catch(() => false);
      if (already) {
        localStorage.setItem(AUTO_PERSIST_STORAGE_KEY, 'granted');
        return 'granted';
      }
    }
    const result = await requestPersistentStorage();
    localStorage.setItem(AUTO_PERSIST_STORAGE_KEY, result);
    return result;
  } catch {
    return 'denied';
  }
}

export interface LowDiskCheckResult {
  lowDisk: boolean;
  remainingBytes: number | null;
  usedPercent: number | null;
}

/**
 * Checks navigator.storage.estimate() before recording starts.
 * Flags lowDisk=true when remaining quota is <200 MB OR >90% full.
 */
export async function checkLowDiskWarning(): Promise<LowDiskCheckResult> {
  const health = await getStorageHealth();
  if (health.quotaBytes === null || health.usageBytes === null) {
    return { lowDisk: false, remainingBytes: null, usedPercent: health.usedPercent };
  }
  const remainingBytes = Math.max(0, health.quotaBytes - health.usageBytes);
  const usedPercent =
    health.usedPercent ??
    Math.min(100, Math.round((health.usageBytes / health.quotaBytes) * 1000) / 10);
  const lowDisk =
    remainingBytes < LOW_DISK_THRESHOLD_BYTES || usedPercent > LOW_DISK_PERCENT_THRESHOLD;
  return { lowDisk, remainingBytes, usedPercent };
}
