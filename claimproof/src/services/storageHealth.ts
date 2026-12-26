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
