import { describe, expect, it } from 'vitest';
import {
  COMMAND_BARCODES,
  encodeCode128Bars,
  parseCommandBarcode,
  renderCode128Svg
} from '../lib/code128';
import { runClaimPreflightAudit } from '../services/claimPreflight';
import { findDuplicateAwbs } from '../services/pdfLabelProcessor';
import type { ClaimItem, RecordingMeta } from '../types';

describe('code128 command barcodes', () => {
  it('encodes all command barcodes into crisp SVG with escaped aria-label', () => {
    for (const cmd of COMMAND_BARCODES) {
      const { bars, totalModules } = encodeCode128Bars(cmd.code);
      expect(bars.length).toBeGreaterThan(10);
      expect(totalModules).toBeGreaterThan(50);

      const svg = renderCode128Svg(cmd.code);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain(`aria-label="${cmd.code}"`);
    }

    const escaped = renderCode128Svg('A<"B"&C');
    expect(escaped).toContain('aria-label="A&lt;&quot;B&quot;&amp;C"');
  });

  it('recognizes CMD:* command codes and ignores regular AWBs', () => {
    expect(parseCommandBarcode('cmd:stop')?.action).toBe('STOP_AND_SAVE');
    expect(parseCommandBarcode('CMD:FLAG:EMPTY')?.action).toBe('FLAG_EMPTY');
    expect(parseCommandBarcode('5894372819')).toBeNull();
    expect(parseCommandBarcode('CMD:UNKNOWN')).toBeNull();
  });
});

describe('claimPreflight audit', () => {
  const baseClaim: ClaimItem = {
    awb: 'AWB1001',
    orderId: 'ORD-1001',
    marketplace: 'Meesho',
    courier: 'Valmo',
    sku: 'KURTA-M',
    qty: 1,
    flagReason: 'Empty package',
    notes: '',
    returnScanAt: Date.now() - 10_000,
    deadlineAt: Date.now() + 48 * 60 * 60 * 1000,
    status: 'not_filed'
  };

  const makeRec = (type: 'dispatch' | 'return', overrides?: Partial<RecordingMeta>): RecordingMeta => ({
    awb: 'AWB1001',
    orderId: 'ORD-1001',
    sku: 'KURTA-M',
    size: 'M',
    qty: 1,
    courier: 'Valmo',
    marketplace: 'Meesho',
    type,
    startedAt: Date.now() - 100_000,
    endedAt: Date.now() - 80_000,
    durationSec: 20,
    videoMime: 'video/mp4',
    videoBytes: 2 * 1024 * 1024,
    photoBytes: 0,
    photoCollage: false,
    vaultPath: '2026-12-26/Dispatch/AWB1001',
    demo: false,
    flagged: false,
    sha256: 'a'.repeat(64),
    ...overrides
  });

  it('returns ready score (100) when dispatch, return, SHA-256, window and letter are complete', () => {
    const report = runClaimPreflightAudit({
      claim: baseClaim,
      dispatchRec: makeRec('dispatch'),
      returnRec: makeRec('return'),
      disputeText:
        'Respected Support Team, I am submitting uncut dispatch and return unboxing evidence for AWB1001.'
    });
    expect(report.level).toBe('ready');
    expect(report.score).toBe(100);
    expect(report.failCount).toBe(0);
  });

  it('flags missing dispatch video, expired window, and missing placeholders', () => {
    const report = runClaimPreflightAudit({
      claim: { ...baseClaim, deadlineAt: Date.now() - 60_000 },
      dispatchRec: null,
      returnRec: null,
      disputeText: 'AWB: [MISSING: AWB]'
    });
    expect(report.level).toBe('blocked');
    expect(report.failCount).toBeGreaterThanOrEqual(2);
    expect(report.checks.some((c) => c.id === 'dispute_text' && c.status === 'warn')).toBe(true);
    expect(
      report.checks.some((c) => c.id === 'file_size' && c.detail.includes('UNVERIFIED'))
    ).toBe(true);
  });
});

describe('findDuplicateAwbs (SmartLabel Pro Pack)', () => {
  it('detects repeated AWBs case-insensitively and ignores blanks', () => {
    const dupes = findDuplicateAwbs([
      { awb: 'AWB111' },
      { awb: 'awb111' },
      { awb: 'AWB222' },
      { awb: '' },
      { awb: 'AWB333' },
      { awb: 'AWB333' },
      { awb: 'AWB333' }
    ]);
    expect(dupes).toEqual([
      { awb: 'AWB333', count: 3 },
      { awb: 'AWB111', count: 2 }
    ]);
  });
});
