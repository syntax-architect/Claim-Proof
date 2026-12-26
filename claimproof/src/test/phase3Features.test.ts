import { describe, expect, it } from 'vitest';
import {
  parseCsvRows,
  parseRupeesToPaise,
  parseSettlementCsv,
  reconcileSettlements
} from '../services/settlementReconciliation';
import { computeRiskAnalytics } from '../services/riskAnalytics';
import { parseD2cOrderCsv } from '../services/csvOrderImport';
import {
  buildWhatsAppProofText,
  generateEscalationTemplate
} from '../config/grievanceTemplates';
import { lookupRegionalString, REGIONAL_PACKS } from '../locales/regional';
import type { ClaimItem, RecordingMeta, StoredOrder } from '../types';

describe('settlementReconciliation (zero-dep CSV + integer paise)', () => {
  it('parses quoted RFC 4180 CSV rows and converts rupee strings to integer paise', () => {
    const rows = parseCsvRows('AWB,Order,Note,Net Payout\n"AWB1","O1","Fee, GST","₹1,234.50"\n');
    expect(rows).toHaveLength(2);
    expect(rows[1][2]).toBe('Fee, GST');
    expect(parseRupeesToPaise('₹1,234.50')).toBe(123450);
    expect(parseRupeesToPaise('-450')).toBe(-45000);
    expect(parseRupeesToPaise('Rs. 899')).toBe(89900);
    expect(parseRupeesToPaise('bad')).toBeNull();
  });

  it('flags unpaid dispatch, short payout, negative payout, and missing return video', () => {
    const csv = [
      'AWB,Order ID,Status,Net Payout',
      'AWB_SHORT,O2,Delivered,400',
      'AWB_NEG,O3,Penalty,-150',
      'AWB_RTN,O4,RTO Return,0'
    ].join('\n');

    const { rows, warnings } = parseSettlementCsv(csv);
    expect(warnings).toHaveLength(0);
    expect(rows).toHaveLength(3);

    const makeOrder = (awb: string, invoiceTotal: number): StoredOrder => ({
      sourceFile: 'f.pdf',
      page: 1,
      marketplace: 'Meesho',
      awb,
      orderId: `ORD-${awb}`,
      courier: 'Valmo',
      sku: 'SKU-1',
      size: 'M',
      color: '',
      qty: 1,
      invoiceTotal,
      contentBox: { x: 0, y: 0, w: 0, h: 0 },
      batchId: 'b1',
      createdAt: 1000
    });

    const makeRec = (awb: string): RecordingMeta => ({
      awb,
      orderId: `ORD-${awb}`,
      sku: 'SKU-1',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: 1000,
      endedAt: 9000,
      durationSec: 8,
      videoMime: 'video/mp4',
      videoBytes: 1000,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: 'x',
      demo: false,
      flagged: false
    });

    const res = reconcileSettlements(
      rows,
      [
        makeOrder('AWB_UNPAID', 500),
        makeOrder('AWB_SHORT', 800),
        makeOrder('AWB_NEG', 500),
        makeOrder('AWB_RTN', 600)
      ],
      [makeRec('AWB_UNPAID')]
    );

    const types = res.findings.map((f) => f.type);
    expect(types).toContain('unpaid_dispatch');
    expect(types).toContain('short_payout');
    expect(types).toContain('negative_payout');
    expect(types).toContain('returned_not_received');
  });
});

describe('riskAnalytics (SKU & Courier leaderboards)', () => {
  it('computes claim rates, weight mismatches, and seal mismatches strictly from local data', () => {
    const baseRec: Omit<RecordingMeta, 'awb' | 'type' | 'weightGrams' | 'sealId'> = {
      orderId: 'O1',
      sku: 'KURTA-RED',
      size: 'L',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      startedAt: 1000,
      endedAt: 9000,
      durationSec: 8,
      videoMime: 'video/mp4',
      videoBytes: 1000,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: 'x',
      demo: false,
      flagged: false
    };
    const recs: RecordingMeta[] = [
      { ...baseRec, awb: 'A1', type: 'dispatch', weightGrams: 500, sealId: 'S1' },
      { ...baseRec, awb: 'A1', type: 'return', weightGrams: 100, sealId: 'S2' },
      { ...baseRec, awb: 'A2', type: 'dispatch', weightGrams: 500, sealId: 'S3' }
    ];
    const claims: ClaimItem[] = [
      {
        awb: 'A1',
        orderId: 'O1',
        marketplace: 'Meesho',
        courier: 'Delhivery',
        sku: 'KURTA-RED',
        qty: 1,
        flagReason: 'Empty package',
        notes: '',
        returnScanAt: 2000,
        deadlineAt: 999999,
        status: 'not_filed',
        amountClaimedPaise: 75000
      }
    ];

    const report = computeRiskAnalytics(recs, claims);
    expect(report.topRiskSkus[0]).toMatchObject({
      sku: 'KURTA-RED',
      claims: 1,
      claimRatePct: 50,
      totalClaimedPaise: 75000
    });
    expect(report.courierLeaderboard[0]).toMatchObject({
      courier: 'Delhivery',
      weightMismatches: 1,
      sealMismatches: 1
    });
  });
});

describe('csvOrderImport (D2C / Shopify / WooCommerce)', () => {
  it('imports D2C orders and skips rows missing both AWB and Order ID', () => {
    const csv = [
      'Order Name,Tracking Number,Lineitem SKU,Lineitem Quantity,Total,Carrier,Channel',
      '#1001,DLV998877,TEE-XL,2,₹999,Delhivery,Shopify',
      ',,,1,500,,'
    ].join('\n');

    const res = parseD2cOrderCsv(csv, 'shopify.csv', 12345);
    expect(res.orders).toHaveLength(1);
    expect(res.skippedCount).toBe(1);
    expect(res.orders[0]).toMatchObject({
      awb: 'DLV998877',
      orderId: '#1001',
      sku: 'TEE-XL',
      qty: 2,
      invoiceTotal: 999,
      courier: 'Delhivery'
    });
  });
});

describe('grievanceTemplates & regional language packs', () => {
  const claim: ClaimItem = {
    awb: 'AWB555',
    orderId: 'ORD555',
    marketplace: 'Flipkart',
    courier: 'Ekart',
    sku: 'WATCH-1',
    qty: 1,
    flagReason: 'Wrong/Swapped item',
    notes: '',
    returnScanAt: 1735190000000,
    deadlineAt: 1735590000000,
    status: 'not_filed'
  };

  it('produces polite L1/L2/L3 escalation templates in EN & HI with zero accusatory words', () => {
    for (const level of ['L1', 'L2', 'L3'] as const) {
      for (const lang of ['en', 'hi'] as const) {
        const text = generateEscalationTemplate(level, lang, { claim });
        expect(text).toContain('AWB555');
        expect(text.toLowerCase()).not.toMatch(/\b(fraud|scam|cheat|theft)\b/);
      }
    }
    const wa = buildWhatsAppProofText({
      awb: 'AWB555',
      orderId: 'ORD555',
      sku: 'WATCH-1',
      qty: 1,
      recordedAt: 1735190000000,
      weightGrams: 340,
      sealId: 'BAG-1'
    });
    expect(wa).toContain('340 g');
    expect(wa).toContain('IST');
  });

  it('provides all 5 regional language packs marked needs-review', () => {
    for (const code of ['gu', 'mr', 'ta', 'te', 'bn'] as const) {
      expect(REGIONAL_PACKS[code].status).toBe('needs-review');
      expect(lookupRegionalString(code, 'nav.recorder')).toBeTruthy();
    }
  });
});
