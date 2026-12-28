import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  getMarketplaceTargetSizeMB,
  isMarketplaceVideoLimitVerified,
  MARKETPLACE_LIMITS,
  UNVERIFIED_LIMIT_STATUS
} from './marketplaceLimits';
import { RECORDER_CONFIG } from './recorderConfig';
import { canReencodeVideoInBrowser } from '../services/videoProcessing';
import { RecordingTimerHud } from '../components/recorder/RecordingTimerHud';
import { runClaimPreflightAudit } from '../services/claimPreflight';
import type { ClaimItem, Marketplace, RecordingMeta } from '../types';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('marketplaceLimits single source of truth & verification flags', () => {
  const allMarketplaces: Marketplace[] = [
    'Meesho',
    'Flipkart',
    'Amazon',
    'AJIO',
    'Snapdeal',
    'Myntra',
    'GlowRoad',
    'Unknown'
  ];

  it('defines one explicit size limit entry per marketplace with boolean verified flag and source link', () => {
    for (const mp of allMarketplaces) {
      const cfg = MARKETPLACE_LIMITS[mp];
      expect(cfg).toBeDefined();
      expect(typeof cfg.maxVideoMB).toBe('number');
      expect(cfg.maxVideoMB).toBeGreaterThan(0);
      expect(typeof cfg.verified).toBe('boolean');
      // None of the marketplace video size limits are officially verified yet; never claim verified
      expect(cfg.verified).toBe(false);
      expect(cfg.lastVerified).toBe(UNVERIFIED_LIMIT_STATUS);
      expect(isMarketplaceVideoLimitVerified(mp)).toBe(false);
      if (mp !== 'Unknown') {
        expect(cfg.sourceUrl.startsWith('https://')).toBe(true);
      }
      expect(getMarketplaceTargetSizeMB(mp)).toBe(cfg.maxVideoMB);
    }
  });

  it('aligns RECORDER_CONFIG.defaultTargetSizeMB with MARKETPLACE_LIMITS.Unknown so max duration fits inside default target', () => {
    expect(RECORDER_CONFIG.defaultTargetSizeMB).toBe(MARKETPLACE_LIMITS.Unknown.maxVideoMB);
    const maxEstimatedBytes = RECORDER_CONFIG.defaultMaxDurationSec * RECORDER_CONFIG.bytesPerSecond;
    const defaultTargetBytes = RECORDER_CONFIG.defaultTargetSizeMB * 1024 * 1024;
    expect(maxEstimatedBytes).toBeLessThanOrEqual(defaultTargetBytes);
  });

  it('reports browser re-encoding capability safely via canReencodeVideoInBrowser()', () => {
    expect(typeof canReencodeVideoInBrowser()).toBe('boolean');
  });

  it('warns the packer before a recording passes the marketplace limit and labels unverified limits', () => {
    const now = 1_770_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now + 150 * 1000); // 150s * 150 KB/s = 22.5 MB (~21.5 MiB, >= 85% of 25 MB)

    render(
      <RecordingTimerHud
        startedAt={now}
        awb="AMZ123456"
        marketplace="Amazon"
        targetSizeMB={MARKETPLACE_LIMITS.Amazon.maxVideoMB}
        targetSizeVerified={MARKETPLACE_LIMITS.Amazon.verified}
      />
    );

    expect(screen.getByText(/Approaching limit/i)).toBeTruthy();
    expect(screen.getByText(/Amazon/i)).toBeTruthy();
    expect(screen.getByText(/unverified/i)).toBeTruthy();
  });

  it('includes unverified disclosure and source URL in claimPreflight when video exceeds marketplace limit', () => {
    const claim: ClaimItem = {
      awb: 'AMZ999',
      orderId: 'ORD-999',
      marketplace: 'Amazon',
      courier: 'Delhivery',
      sku: 'SKU-1',
      qty: 1,
      flagReason: 'Damaged',
      notes: '',
      returnScanAt: Date.now() - 10_000,
      deadlineAt: Date.now() + 48 * 3_600_000,
      status: 'not_filed'
    };
    const bigRec: RecordingMeta = {
      awb: 'AMZ999',
      orderId: 'ORD-999',
      sku: 'SKU-1',
      size: 'M',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Amazon',
      type: 'dispatch',
      startedAt: Date.now() - 200_000,
      endedAt: Date.now() - 20_000,
      durationSec: 180,
      videoMime: 'video/mp4',
      videoBytes: 30 * 1024 * 1024,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-12-28/Dispatch/AMZ999',
      demo: false,
      flagged: false,
      sha256: 'a'.repeat(64)
    };

    const report = runClaimPreflightAudit({ claim, dispatchRec: bigRec, returnRec: null });
    const sizeCheck = report.checks.find((c) => c.id === 'file_size');
    expect(sizeCheck?.status).toBe('warn');
    expect(sizeCheck?.detail).toContain('25 MB');
    expect(sizeCheck?.detail).toContain('UNVERIFIED');
    expect(sizeCheck?.nextStep).toContain('smaller copy');
  });
});
