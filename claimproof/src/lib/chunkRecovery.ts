/* SABOOT Suite — Chunk-load error auto-recovery guard.
 * Protects warehouse users from white screens after a fresh deploy replaces
 * hashed JS/CSS chunk filenames. Uses a 1-time sessionStorage guard so a
 * genuine outage never causes an infinite reload loop. */

export const CHUNK_RELOAD_GUARD_KEY = 'saboot_chunk_reload_once';

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk \d+ failed/i,
  /loading css chunk \d+ failed/i,
  /error loading dynamically imported module/i,
  /unable to preload css for/i
];

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? `${error.name}: ${error.message}`
        : typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message ?? '')
          : '';
  return CHUNK_ERROR_PATTERNS.some((re) => re.test(message));
}

/**
 * Triggers a reload at most once per session when a chunk fails to load.
 * Returns `true` if reload was triggered, `false` if suppressed to avoid a loop.
 */
export function tryChunkErrorReload(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined =
    typeof window !== 'undefined' ? window.sessionStorage : null,
  reloadFn: () => void = () => {
    if (typeof window !== 'undefined') window.location.reload();
  }
): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(CHUNK_RELOAD_GUARD_KEY) === '1') {
      return false;
    }
    storage.setItem(CHUNK_RELOAD_GUARD_KEY, '1');
  } catch {
    // If sessionStorage is blocked, do not risk an infinite reload loop
    return false;
  }
  reloadFn();
  return true;
}

export function clearChunkReloadGuard(
  storage: Pick<Storage, 'removeItem'> | null | undefined =
    typeof window !== 'undefined' ? window.sessionStorage : null
): void {
  try {
    storage?.removeItem(CHUNK_RELOAD_GUARD_KEY);
  } catch {
    /* ignore */
  }
}

let installed = false;

export function setupChunkErrorRecovery(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  window.addEventListener('vite:preloadError', (event) => {
    const didReload = tryChunkErrorReload();
    if (didReload) {
      event.preventDefault();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (isChunkLoadError(event.reason)) {
      const didReload = tryChunkErrorReload();
      if (didReload) {
        event.preventDefault();
      }
    }
  });

  // Reset the guard only after the app stays healthy for 15 seconds so a future
  // deploy in the same long-lived warehouse tab can still auto-recover once.
  window.setTimeout(() => {
    clearChunkReloadGuard();
  }, 15_000);
}
