import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { activateDemoPlan, deactivateLicense } from '../services/licenseService';
import { compareParcelWeights, parseScaleWeightLine } from '../services/weighingScale';
import { addItemScan, compareSealIds, isValidImei } from '../services/packingVerification';
import { computeOperatorKpis, hashOperatorPin, verifyOperatorPin } from '../services/operatorService';
import { generateHandoverCustodyPdf } from '../services/handoverCustodyPdf';
import type { ClaimItem, OperatorProfile, RecordingMeta } from '../types';

describe('weighingScale service', () => {
  it('parses common USB/RS232 scale ASCII lines into integer grams', () => {
    expect(parseScaleWeightLine('ST,GS,+ 0.420kg')).toMatchObject({ grams: 420, stable: true });
    expect(parseScaleWeightLine('US,NT,+ 1.250 kg')).toMatchObject({ grams: 1250, stable: false });
    expect(parseScaleWeightLine('WT:385g')).toMatchObject({ grams: 385, stable: true });
    expect(parseScaleWeightLine('500')).toMatchObject({ grams: 500, stable: true });
    expect(parseScaleWeightLine('   ')).toBeNull();
  });

  it('flags dispatch vs return weight mismatches outside tolerance', () => {
    expect(compareParcelWeights(420, 415).status).toBe('match');
    const mismatch = compareParcelWeights(420, 180);
    expect(mismatch.status).toBe('mismatch');
    expect(mismatch.deltaGrams).toBe(-240);
    expect(compareParcelWeights(420, null).status).toBe('missing');
  });
});

describe('packingVerification (IMEI, Item scans, Security Seal)', () => {
  it('validates IMEI checksum via ISO Luhn algorithm', () => {
    expect(isValidImei('490154203237518')).toBe(true);
    expect(isValidImei('490154203237519')).toBe(false);
    expect(isValidImei('12345')).toBe(false);
  });

  it('rejects duplicate IMEIs/serials while allowing regular SKU scans', () => {
    const first = addItemScan([], '490154203237518');
    expect(first.ok).toBe(true);
    expect(first.entry?.kind).toBe('imei');

    const dupe = addItemScan(first.entries, '490154203237518');
    expect(dupe.ok).toBe(false);
    expect(dupe.reason).toBe('duplicate_serial');

    const sku = addItemScan(first.entries, 'KURTA-M');
    expect(sku.ok).toBe(true);
    expect(sku.entry?.kind).toBe('sku');
  });

  it('pairs dispatch and return security bag seal IDs case-insensitively', () => {
    expect(compareSealIds('bag-88412', 'BAG-88412')).toBe('match');
    expect(compareSealIds('BAG-88412', 'BAG-99999')).toBe('mismatch');
    expect(compareSealIds('BAG-88412', '')).toBe('missing');
  });
});

describe('operatorService (salted SHA-256 PINs & shift KPIs)', () => {
  it('hashes and verifies operator PINs with salt', async () => {
    const salt = '0123456789abcdef';
    const hash = await hashOperatorPin('4829', salt);
    const profile: OperatorProfile = {
      id: 1,
      name: 'Anita',
      role: 'operator',
      pinSalt: salt,
      pinHash: hash,
      active: true,
      createdAt: Date.now()
    };
    expect(await verifyOperatorPin(profile, '4829')).toBe(true);
    expect(await verifyOperatorPin(profile, '0000')).toBe(false);
  });

  it('computes per-operator KPI metrics including claim rate', () => {
    const base: Omit<RecordingMeta, 'awb' | 'type' | 'durationSec' | 'flagged'> = {
      orderId: 'O1',
      sku: 'S1',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      startedAt: 1000,
      endedAt: 10000,
      videoMime: 'video/mp4',
      videoBytes: 1000,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: 'x',
      demo: false,
      operatorId: 1,
      operatorName: 'Anita',
      supervisorStatus: 'pending'
    };

    const recs: RecordingMeta[] = [
      { ...base, awb: 'A1', type: 'dispatch', durationSec: 20, flagged: false },
      { ...base, awb: 'A2', type: 'dispatch', durationSec: 40, flagged: true }
    ];
    const claims: ClaimItem[] = [
      {
        awb: 'A2',
        orderId: 'O2',
        marketplace: 'Meesho',
        courier: 'Valmo',
        sku: 'S1',
        qty: 1,
        flagReason: 'Empty package',
        notes: '',
        returnScanAt: 2000,
        deadlineAt: 999999,
        status: 'not_filed'
      }
    ];

    const kpis = computeOperatorKpis(recs, claims);
    expect(kpis).toHaveLength(1);
    expect(kpis[0].totalParcels).toBe(2);
    expect(kpis[0].avgDurationSec).toBe(30);
    expect(kpis[0].flaggedCount).toBe(1);
    expect(kpis[0].claimRatePct).toBe(50);
  });
});

describe('handoverCustodyPdf generator', () => {
  beforeEach(async () => {
    await activateDemoPlan?.('warehouse');
  });
  afterEach(async () => {
    await deactivateLicense();
  });
  it('generates valid PDF bytes containing handover header', async () => {
    const bytes = await generateHandoverCustodyPdf({
      courier: 'Delhivery',
      agentName: 'Suresh',
      agentPhone: '9876543210',
      agentIdCode: 'DLV-42',
      labels: [
        { awb: 'DLV10001', orderId: 'ORD-1', sku: 'SHIRT-L', qty: 2 },
        { awb: 'DLV10002', orderId: 'ORD-2', sku: 'JEANS-32', qty: 1 }
      ]
    });
    expect(bytes.byteLength).toBeGreaterThan(800);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
  });
});
