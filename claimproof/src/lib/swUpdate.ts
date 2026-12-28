/**
 * Service Worker update listener helper.
 * Listens for waiting workers captured by main.tsx (`cp-sw-update` / `window.__cpWaitingWorker`)
 * so users are notified when a new version is deployed while the app is open,
 * without ever force-reloading mid-recording.
 */

export function applySwUpdate(worker?: ServiceWorker): void {
  const target = worker ?? (typeof window !== 'undefined' ? window.__cpWaitingWorker : undefined);
  target?.postMessage({ type: 'SKIP_WAITING' });
}

export function setupSwUpdateListener(onUpdate: (worker: ServiceWorker) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;

  if (window.__cpWaitingWorker) {
    onUpdate(window.__cpWaitingWorker);
  }

  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ worker?: ServiceWorker }>;
    const worker = custom.detail?.worker ?? window.__cpWaitingWorker;
    if (worker) {
      onUpdate(worker);
    }
  };

  window.addEventListener('cp-sw-update', handler);
  return () => {
    window.removeEventListener('cp-sw-update', handler);
  };
}
