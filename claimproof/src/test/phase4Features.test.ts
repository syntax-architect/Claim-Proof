import { describe, expect, it } from 'vitest';
import { formatParcelCallout } from '../lib/voiceCallouts';
import { parseCancellationInput } from '../services/cancellationWatchlist';
import { SIX_ANGLE_SLOTS } from '../services/sixAngleCapture';
import { buildSessionAuditCsv } from '../services/sessionAuditLog';
import { computeSkuPnl } from '../services/skuPnlService';
import { computeVolumetricAudit } from '../config/volumetricDivisors';
import type { RecordingMeta, StoredOrder } from '../types';

describe('voiceCallouts', () => {
  it('formats EN and HI spoken callouts for multi-qty and duplicate alerts', () => {
    const en = formatParcelCallout({
      qty: 3,
      size: 'XL',
      sku: 'KURTA-BLU',
      duplicateCount: 1,
      isReturn: true
    });
    expect(en).toContain('Return unboxing');
    expect(en).toContain('duplicate AWB');
    expect(en).toContain('3 units');
    expect(en).toContain('size XL');

    const hi = formatParcelCallout({ qty: 2, size: 'M' }, 'hi');
    expect(hi).toContain('2 पीस');
  });
});

describe('cancellationWatchlist parser', () => {
  it('parses both pasted AWB lists and CSVs with reason column', () => {
    const pasted = parseCancellationInput('AWB111, awb222\nAWB333');
    expect(pasted.map((e) => e.awb)).toEqual(['AWB111', 'AWB222', 'AWB333']);

    const csv = parseCancellationInput('AWB,Reason\nDLV999,Buyer requested cancel\n');
    expect(csv).toHaveLength(1);
    expect(csv[0]).toMatchObject({ awb: 'DLV999', reason: 'Buyer requested cancel' });
  });
});

describe('sixAngleCapture slots', () => {
  it('defines all 6 sequential parcel angles', () => {
    expect(SIX_ANGLE_SLOTS.map((s) => s.id)).toEqual([
      'front',
      'back',
      'left',
      'right',
      'top',
      'bottom'
    ]);
  });
});

describe('sessionAuditLog CSV', () => {
  it('emits UTF-8 BOM Excel-ready CSV with IST timestamps and SHA-256', () => {
    const rec: RecordingMeta = {
      awb: 'AWB777',
      orderId: 'ORD777',
      sku: 'SKU,Quoted',
      size: 'L',
      qty: 2,
      courier: 'Valmo',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: 1735190000000,
      endedAt: 1735190020000,
      durationSec: 20,
      videoMime: 'video/mp4',
      videoBytes: 2048,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-12-26/Dispatch/AWB777',
      demo: false,
      flagged: false,
      weightGrams: 420,
      sealId: 'BAG-123',
      sha256: 'a'.repeat(64),
      prevHash: 'GENESIS'
    };
    const csv = buildSessionAuditCsv([rec]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"SKU,Quoted"');
    expect(csv).toContain('IST');
    expect(csv).toContain('BAG-123');
    expect(csv).toContain('a'.repeat(64));
  });
});

describe('skuPnlService (integer paise)', () => {
  it('computes net profit and margin percentage accurately per SKU', () => {
    const order: StoredOrder = {
      sourceFile: 'f.pdf',
      page: 1,
      marketplace: 'Meesho',
      awb: 'A1',
      orderId: 'O1',
      courier: 'Valmo',
      sku: 'SAREE-1',
      size: 'Free',
      color: '',
      qty: 2,
      invoiceTotal: 1000, // 100000 paise
      contentBox: { x: 0, y: 0, w: 0, h: 0 },
      batchId: 'b1',
      createdAt: 1000
    };
    const res = computeSkuPnl(
      [
        {
          sku: 'SAREE-1',
          cogsPaise: 30000, // 2 × ₹300 = ₹600
          packagingPaise: 2000, // 2 × ₹20 = ₹40
          adsPaise: 3000, // 2 × ₹30 = ₹60
          updatedAt: 1000
        }
      ],
      [order]
    );
    expect(res.rows[0].grossRevenuePaise).toBe(100000);
    expect(res.rows[0].netProfitPaise).toBe(30000); // ₹300
    expect(res.rows[0].marginPct).toBe(30);
  });
});

describe('volumetricDivisors overcharge calculator', () => {
  it('calculates cross-slab overcharge, rounds volumetric with Math.ceil, and marks divisor/slab UNVERIFIED', () => {
    const res = computeVolumetricAudit({
      lengthCm: 25,
      widthCm: 20,
      heightCm: 10, // (5000 / 5000) * 1000 = 1000g
      actualGrams: 450,
      billedGrams: 1600,
      divisor: 5000,
      billingSlabGrams: 500,
      ratePerSlabPaise: 4000
    });
    expect(res.divisorStatus).toBe('UNVERIFIED');
    expect(res.billingSlabStatus).toBe('UNVERIFIED');
    expect(res.billingSlabGrams).toBe(500);
    expect(res.volumetricGrams).toBe(1000);
    expect(res.rawChargeableGrams).toBe(1000);
    expect(res.expectedBilledSlabGrams).toBe(1000);
    expect(res.actualBilledSlabGrams).toBe(2000);
    expect(res.overchargedSlabs).toBe(2);
    expect(res.sameSlabDifference).toBe(false);
    expect(res.isOvercharged).toBe(true);
    expect(res.overchargeGrams).toBe(600);
    // 1600g -> 2000g slab (4); 1000g -> 1000g slab (2); diff = 2 × ₹40 = ₹80 = 8000 paise
    expect(res.estimatedOverchargePaise).toBe(8000);
  });

  it('reports ₹0 slab overcharge when raw gram difference falls inside the same billing slab', () => {
    const res = computeVolumetricAudit({
      lengthCm: 10,
      widthCm: 10,
      heightCm: 10, // (1000 / 5000) * 1000 = 200g
      actualGrams: 320,
      billedGrams: 480, // raw +160g, but both round to 500g slab
      divisor: 5000,
      billingSlabGrams: 500,
      ratePerSlabPaise: 5500
    });
    expect(res.volumetricGrams).toBe(200);
    expect(res.rawChargeableGrams).toBe(320);
    expect(res.expectedBilledSlabGrams).toBe(500);
    expect(res.actualBilledSlabGrams).toBe(500);
    expect(res.overchargedSlabs).toBe(0);
    expect(res.overchargeGrams).toBe(160);
    expect(res.sameSlabDifference).toBe(true);
    expect(res.isOvercharged).toBe(false);
    expect(res.estimatedOverchargePaise).toBe(0);
    expect(res.summary).toMatch(/₹0 slab overcharge/i);
  });

  it('uses Math.ceil for volumetric weight, supports custom billing slabs, and assumes no magic ₹ rate', () => {
    const res = computeVolumetricAudit({
      lengthCm: 17,
      widthCm: 13,
      heightCm: 11, // (2431 / 5000) * 1000 = 486.2 -> ceil 487g
      actualGrams: 300,
      billedGrams: 1100, // expected 1000g slab, billed 2000g slab
      divisor: 5000,
      billingSlabGrams: 1000
    });
    expect(res.volumetricGrams).toBe(487);
    expect(res.expectedBilledSlabGrams).toBe(1000);
    expect(res.actualBilledSlabGrams).toBe(2000);
    expect(res.overchargedSlabs).toBe(1);
    expect(res.ratePerSlabPaise).toBe(0);
    expect(res.estimatedOverchargePaise).toBe(0);
  });
});
