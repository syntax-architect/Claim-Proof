// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { db } from '../db/schema';
import { I18nProvider, loadHindiCatalog, STORAGE_KEY } from '../lib/i18n';
import { ToastProvider } from '../components/ui';
import { PaywallProvider } from '../providers/PaywallProvider';
import VaultPage from '../pages/VaultPage';
import { OperatorKpiPanel } from '../components/vault/OperatorKpiPanel';
import { VaultOpsPanel } from '../components/vault/VaultOpsPanel';
import { buildSessionAuditCsv } from '../services/sessionAuditLog';
import { computeOperatorKpis } from '../services/operatorService';
import { buildRestockQueue, buildRestockQueueCsv } from '../services/restockQueueService';
import { parseSkuLocationsCsv } from '../services/skuLocationService';
import { parseRtoPincodesInput, matchWatchedPincode } from '../services/rtoWatchlist';
import type { ClaimItem, RecordingMeta, ReturnVideoMeta } from '../types';

function wrap(ui: React.ReactElement) {
  return (
    <I18nProvider>
      <ToastProvider>
        <PaywallProvider>{ui}</PaywallProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

describe('Vault & ops regression suite (empty DB + legacy records)', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let windowErrors: unknown[] = [];
  const onError = (e: ErrorEvent) => windowErrors.push(e.error ?? e.message);

  beforeEach(async () => {
    windowErrors = [];
    window.addEventListener('error', onError);
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await db.recordings.clear();
    await db.orders.clear();
    await db.claims.clear();
    await db.operators.clear();
    await db.returnVideos.clear();
    await db.skuLocations.clear();
    await db.rtoPincodes.clear();
  });

  afterEach(() => {
    window.removeEventListener('error', onError);
    consoleErrorSpy.mockRestore();
  });

  it('mounts VaultPage, OperatorKpiPanel, and VaultOpsPanel cleanly on an empty DB', async () => {
    const { unmount } = render(wrap(<VaultPage />));
    await waitFor(() => {
      expect(screen.getByText('Vault')).toBeTruthy();
      expect(screen.getByTestId('feature-gate-operatorProfiles')).toBeTruthy();
      expect(screen.getByTestId('feature-gate-returnRestockQueue')).toBeTruthy();
    });
    unmount();

    const op = render(wrap(<OperatorKpiPanel />));
    expect(screen.getByTestId('operator-kpi-panel')).toBeTruthy();
    op.unmount();

    const ops = render(wrap(<VaultOpsPanel />));
    expect(screen.getByTestId('vault-ops-panel')).toBeTruthy();
    ops.unmount();

    expect(windowErrors).toEqual([]);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('mounts cleanly with legacy records missing optional arrays and numeric fields', async () => {
    // Seed legacy-shaped recording (no itemScans, no videoBytes/photoBytes/durationSec)
    await db.recordings.add({
      awb: 'LEGACY_AWB_001',
      orderId: 'ORD_LEGACY_1',
      sku: 'KURTI-LEGACY-M',
      size: 'M',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: Date.now() - 10_000,
      endedAt: Date.now(),
      vaultPath: '2026-01-01/Dispatch/LEGACY_AWB_001',
      demo: false,
      flagged: false
    } as unknown as RecordingMeta);

    // Seed legacy-shaped claim (no auditTrail)
    await db.claims.add({
      awb: 'LEGACY_AWB_001',
      orderId: 'ORD_LEGACY_1',
      marketplace: 'Meesho',
      courier: 'Delhivery',
      sku: 'KURTI-LEGACY-M',
      qty: 1,
      flagReason: 'Damaged',
      returnScanAt: Date.now() - 5000,
      deadlineAt: Date.now() + 72 * 3600 * 1000,
      status: 'pending'
    } as unknown as ClaimItem);

    // Seed legacy-shaped returnVideo
    await db.returnVideos.add({
      awb: 'LEGACY_RET_001',
      orderId: 'ORD_RET_1',
      sku: 'SAREE-SILK',
      qty: 1,
      courier: 'Ekart',
      marketplace: 'Flipkart',
      condition: 'good',
      startedAt: Date.now() - 4000,
      endedAt: Date.now(),
      durationSec: 12,
      videoMime: 'video/mp4',
      videoBytes: 1024,
      vaultPath: '2026-01-01/Return/LEGACY_RET_001',
      partial: false
    } as unknown as ReturnVideoMeta);

    const { unmount } = render(wrap(<VaultPage />));
    await waitFor(() => {
      expect(screen.getByText('LEGACY_AWB_001')).toBeTruthy();
      expect(screen.getByTestId('feature-gate-operatorProfiles')).toBeTruthy();
      expect(screen.getByTestId('feature-gate-returnRestockQueue')).toBeTruthy();
    });
    unmount();

    expect(windowErrors).toEqual([]);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('guards vault helper services against undefined or malformed inputs', () => {
    expect(computeOperatorKpis(undefined as unknown as RecordingMeta[], undefined as unknown as ClaimItem[])).toEqual([]);
    expect(buildRestockQueue(undefined as unknown as ReturnVideoMeta[])).toEqual({
      restock: [],
      quarantine: [],
      dispute: [],
      total: 0
    });
    expect(
      buildRestockQueueCsv({
        restock: undefined as unknown as ReturnVideoMeta[],
        quarantine: undefined as unknown as ReturnVideoMeta[],
        dispute: undefined as unknown as ReturnVideoMeta[],
        total: 0
      })
    ).toContain('Grade,Condition');
    expect(buildSessionAuditCsv(undefined as unknown as RecordingMeta[])).toContain('Date (IST)');
    expect(parseSkuLocationsCsv('')).toEqual([]);
    expect(parseRtoPincodesInput('')).toEqual([]);
    expect(matchWatchedPincode('110001', undefined as unknown as [])).toBeNull();
  });

  it('renders localized Hindi labels in VaultPage when locale is hi', async () => {
    await loadHindiCatalog();
    localStorage.setItem(STORAGE_KEY, 'hi');
    try {
      const { unmount } = render(wrap(<VaultPage />));
      await waitFor(() => {
        expect(screen.getByText('वॉल्ट')).toBeTruthy();
        expect(screen.getByText('कुल रिकॉर्डिंग्स')).toBeTruthy();
        expect(screen.getByText('डिस्पैच / रिटर्न')).toBeTruthy();
        expect(screen.getByText('फ़्लैग किए गए रिटर्न')).toBeTruthy();
        expect(screen.getByText('डिस्क पर साक्ष्य')).toBeTruthy();
        expect(screen.getByText('टीम और KPIs')).toBeTruthy();
        expect(screen.getByText('वेयरहाउस ऑप्स')).toBeTruthy();
      });
      unmount();
    } finally {
      localStorage.removeItem(STORAGE_KEY);
    }
  });
});
