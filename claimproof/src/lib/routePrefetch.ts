/* Hover/focus/idle route chunk prefetcher for near-instant navigation. */

import { isFeatureEnabled } from '../config/featureFlags';
import type { Route } from './router';

const prefetched = new Set<Route>();

const PREFETCHERS: Partial<Record<Route, () => Promise<unknown>>> = {
  labels: () => import('../components/smartlabel/SmartLabelWorkbench'),
  recorder: () => import('../components/recorder/VideoRecorderStation'),
  claims: () => import('../components/claims/ClaimRadarDashboard'),
  money: () => import('../pages/MoneyPage'),
  vault: () => import('../pages/VaultPage'),
  verify: () => import('../pages/VerifyProofPage'),
  pricing: () => import('../pages/PricingPage'),
  settings: () => import('../pages/SettingsPage'),
  'scanner-test': () => import('../pages/ScannerTestPage'),
  support: () => import('../pages/SupportPage')
};

export function prefetchRoute(route: Route): void {
  if (typeof window === 'undefined' || !isFeatureEnabled('routePrefetch')) return;
  if (prefetched.has(route)) return;
  const loader = PREFETCHERS[route];
  if (!loader) return;
  prefetched.add(route);
  void loader().catch(() => {
    prefetched.delete(route);
  });
}

export function scheduleIdlePrefetch(routes: Route[]): () => void {
  if (typeof window === 'undefined' || !isFeatureEnabled('routePrefetch')) return () => {};
  const run = () => {
    for (const r of routes) prefetchRoute(r);
  };
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(run, { timeout: 2500 });
    return () => win.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(run, 1500);
  return () => window.clearTimeout(timer);
}
