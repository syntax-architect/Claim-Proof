import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { activateDemoPlan, deactivateLicense } from '../services/licenseService';
import { generateBsaSection63DraftPdf } from '../services/bsaSection63Pdf';
import { generateWeightDisputePdf } from '../services/weightDisputePdf';
import { checkExpectedSkuWeight, parseSkuLocationsCsv } from '../services/skuLocationService';
import {
  isValidIndianPincode,
  matchWatchedPincode,
  parseRtoPincodesInput
} from '../services/rtoWatchlist';
import { buildRestockQueue, buildRestockQueueCsv } from '../services/restockQueueService';
import type { ReturnVideoMeta } from '../types';

describe('bsaSection63Pdf draft generator', () => {
  beforeEach(async () => {
    await activateDemoPlan?.('claimradar');
  });
  afterEach(async () => {
    await deactivateLicense();
  });
  it('generates a valid PDF starting with %PDF-', async () => {
    const bytes = await generateBsaSection63DraftPdf({
      awb: 'BSA-AWB-1',
      orderId: 'ORD-1',
      sku: 'PHONE-1',
      fileName: 'Dispatch_Video_BSA-AWB-1.mp4',
      fileBytes: 512000,
      recordedAt: 1735190000000,
      sha256: 'a'.repeat(64),
      prevHash: 'GENESIS'
    });
    expect(bytes.byteLength).toBeGreaterThan(800);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  });
});

describe('weightDisputePdf generator', () => {
  beforeEach(async () => {
    await activateDemoPlan?.('claimradar');
  });
  afterEach(async () => {
    await deactivateLicense();
  });
  it('generates a valid PDF evidence pack', async () => {
    const bytes = await generateWeightDisputePdf({
      awb: 'WT-AWB-1',
      orderId: 'ORD-WT-1',
      courier: 'Delhivery',
      lengthCm: 25,
      widthCm: 20,
      heightCm: 10,
      actualGrams: 400,
      billedGrams: 1500,
      divisor: 5000,
      billingSlabGrams: 500,
      ratePerSlabPaise: 4000,
      sha256: 'b'.repeat(64)
    });
    expect(bytes.byteLength).toBeGreaterThan(800);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  });
});

describe('skuLocationService (rack/bin & expected weight)', () => {
  it('parses bin CSV and detects underweight multi-qty parcels', () => {
    const rows = parseSkuLocationsCsv('SKU,Rack/Bin,Expected Weight\nKURTA-M,B-04,250\n');
    expect(rows).toEqual([
      expect.objectContaining({ sku: 'KURTA-M', rackBin: 'B-04', expectedGrams: 250 })
    ]);
    expect(checkExpectedSkuWeight(490, 250, 2).status).toBe('match');
    expect(checkExpectedSkuWeight(260, 250, 2).status).toBe('underweight');
    expect(checkExpectedSkuWeight(650, 250, 2).status).toBe('overweight');
  });
});

describe('rtoWatchlist (6-digit Indian pincodes)', () => {
  it('validates, parses, and matches watched pincodes in text', () => {
    expect(isValidIndianPincode('110001')).toBe(true);
    expect(isValidIndianPincode('012345')).toBe(false);
    expect(isValidIndianPincode('12345')).toBe(false);

    const list = parseRtoPincodesInput('110001, 400001\n560001');
    expect(list).toHaveLength(3);
    expect(matchWatchedPincode('Ship to New Delhi - 110001', list)?.pincode).toBe('110001');
    expect(matchWatchedPincode('Ship to Jaipur - 302001', list)).toBeNull();
  });
});

describe('restockQueueService', () => {
  it('classifies return conditions into restock, quarantine, and dispute buckets', () => {
    const makeRv = (awb: string, condition: ReturnVideoMeta['condition']): ReturnVideoMeta => ({
      awb,
      orderId: `O-${awb}`,
      sku: 'S1',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      condition,
      startedAt: 1735190000000,
      endedAt: 1735190010000,
      durationSec: 10,
      videoMime: 'video/mp4',
      videoBytes: 1000,
      vaultPath: 'x',
      partial: false,
      checklistCompletedCount: 6,
      checklistTotalCount: 6,
      demo: false
    });

    const q = buildRestockQueue([
      makeRv('R1', 'good'),
      makeRv('R2', 'damaged'),
      makeRv('R3', 'used_worn'),
      makeRv('R4', 'empty'),
      makeRv('R5', 'wrong_item')
    ]);
    expect(q.restock).toHaveLength(1);
    expect(q.quarantine).toHaveLength(2);
    expect(q.dispute).toHaveLength(2);

    const csv = buildRestockQueueCsv(q);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('READY_TO_RESTOCK');
    expect(csv).toContain('QUARANTINE');
    expect(csv).toContain('DISPUTE');
  });
});
