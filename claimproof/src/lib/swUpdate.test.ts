import { afterEach, describe, expect, it, vi } from 'vitest';
import { applySwUpdate, setupSwUpdateListener } from './swUpdate';

describe('swUpdate listener', () => {
  afterEach(() => {
    delete window.__cpWaitingWorker;
  });

  it('notifies immediately when a waiting worker is already registered', () => {
    const fakeWorker = { postMessage: vi.fn() } as unknown as ServiceWorker;
    window.__cpWaitingWorker = fakeWorker;
    const onUpdate = vi.fn();

    const cleanup = setupSwUpdateListener(onUpdate);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(fakeWorker);
    cleanup();
  });

  it('notifies when cp-sw-update fires and removes listener on cleanup', () => {
    const fakeWorker = { postMessage: vi.fn() } as unknown as ServiceWorker;
    const onUpdate = vi.fn();

    const cleanup = setupSwUpdateListener(onUpdate);
    window.dispatchEvent(new CustomEvent('cp-sw-update', { detail: { worker: fakeWorker } }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledWith(fakeWorker);

    cleanup();
    window.dispatchEvent(new CustomEvent('cp-sw-update', { detail: { worker: fakeWorker } }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('posts SKIP_WAITING to the waiting worker without forcing mid-recording reload', () => {
    const postMessage = vi.fn();
    const fakeWorker = { postMessage } as unknown as ServiceWorker;

    applySwUpdate(fakeWorker);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });
});
