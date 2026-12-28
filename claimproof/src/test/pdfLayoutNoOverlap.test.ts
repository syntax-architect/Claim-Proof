import { writeFileSync } from 'node:fs';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { PDFDocument, PDFPage } from 'pdf-lib';
import { processLabelFiles } from '../services/pdfLabelProcessor';
import { generateClaimSummaryPdf } from '../services/claimSummaryPdf';
import { generateBsaSection63DraftPdf } from '../services/bsaSection63Pdf';
import { generateHandoverCustodyPdf } from '../services/handoverCustodyPdf';
import { generateWeightDisputePdf } from '../services/weightDisputePdf';
import * as licenseService from '../services/licenseService';

interface TextDraw {
  pageIndex: number;
  text: string;
  x: number;
  y: number;
  size: number;
  width: number;
  top: number;
  bottom: number;
  pageW: number;
  pageH: number;
}

interface FilledRectDraw {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  isBorderOnly: boolean;
}

function capturePdfDraws() {
  const texts: TextDraw[] = [];
  const rects: FilledRectDraw[] = [];
  const pageIds = new WeakMap<object, number>();
  let nextPageIdx = 0;

  const getPageIdx = (p: PDFPage): number => {
    let id = pageIds.get(p);
    if (id === undefined) {
      id = nextPageIdx++;
      pageIds.set(p, id);
    }
    return id;
  };

  const origDrawText = PDFPage.prototype.drawText;
  const origDrawRect = PDFPage.prototype.drawRectangle;

  const textSpy = vi
    .spyOn(PDFPage.prototype, 'drawText')
    .mockImplementation(function (this: PDFPage, text: string, options?: any) {
      const x = options?.x ?? 0;
      const y = options?.y ?? 0;
      const size = options?.size ?? 12;
      const font = options?.font;
      const width = font && typeof font.widthOfTextAtSize === 'function' ? font.widthOfTextAtSize(text, size) : text.length * size * 0.52;
      const { width: pageW, height: pageH } = this.getSize();
      texts.push({
        pageIndex: getPageIdx(this),
        text,
        x,
        y,
        size,
        width,
        // Approximate Helvetica/Courier ascender & descender envelope around baseline y
        top: y + size * 0.72,
        bottom: y - size * 0.18,
        pageW,
        pageH
      });
      return origDrawText.call(this, text, options);
    });

  const rectSpy = vi
    .spyOn(PDFPage.prototype, 'drawRectangle')
    .mockImplementation(function (this: PDFPage, options?: any) {
      const hasFill = options?.color !== undefined;
      rects.push({
        pageIndex: getPageIdx(this),
        x: options?.x ?? 0,
        y: options?.y ?? 0,
        width: options?.width ?? 0,
        height: options?.height ?? 0,
        isBorderOnly: !hasFill
      });
      return origDrawRect.call(this, options);
    });

  return {
    texts,
    rects,
    restore() {
      textSpy.mockRestore();
      rectSpy.mockRestore();
    }
  };
}

function findTextOverlaps(texts: TextDraw[]): string[] {
  const overlaps: string[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.pageIndex !== b.pageIndex) continue;
      if (!a.text.trim() || !b.text.trim()) continue;
      const horizOverlap = a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5;
      const vertOverlap = a.bottom < b.top - 0.5 && b.bottom < a.top - 0.5;
      if (horizOverlap && vertOverlap) {
        overlaps.push(
          `Page ${a.pageIndex + 1}: "${a.text}" [x=${a.x.toFixed(1)}..${(a.x + a.width).toFixed(1)}, y=${a.bottom.toFixed(1)}..${a.top.toFixed(1)}] overlaps "${b.text}" [x=${b.x.toFixed(1)}..${(b.x + b.width).toFixed(1)}, y=${b.bottom.toFixed(1)}..${b.top.toFixed(1)}]`
        );
      }
    }
  }
  return overlaps;
}

/**
 * Checks that filled bars (height <= 30pt, e.g. zebra/header rows) do not partially
 * slice across text drawn BEFORE that bar (a classic PDF row-spacing overlap bug).
 */
function findPartialBarCollisions(texts: TextDraw[], rects: FilledRectDraw[]): string[] {
  const issues: string[] = [];
  for (const r of rects) {
    if (r.isBorderOnly || r.height > 26 || r.height < 10) continue;
    const rTop = r.y + r.height;
    const rBottom = r.y;
    for (const t of texts) {
      if (t.pageIndex !== r.pageIndex || !t.text.trim()) continue;
      const hOverlap = t.x < r.x + r.width - 1 && r.x < t.x + t.width - 1;
      if (!hOverlap) continue;
      // Cleanly inside OR cleanly outside is OK; partial slicing across a text line is a bug!
      const fullyInside = t.bottom >= rBottom - 0.5 && t.top <= rTop + 0.5;
      const fullyOutside = t.top <= rBottom + 0.2 || t.bottom >= rTop - 0.2;
      if (!fullyInside && !fullyOutside) {
        issues.push(
          `Page ${t.pageIndex + 1}: bar [y=${rBottom.toFixed(1)}..${rTop.toFixed(1)}] cuts across "${t.text}" [y=${t.bottom.toFixed(1)}..${t.top.toFixed(1)}]`
        );
      }
    }
  }
  return issues;
}

function findRightEdgeOverflows(texts: TextDraw[], rightMargin = 20): string[] {
  const issues: string[] = [];
  for (const t of texts) {
    if (!t.text.trim()) continue;
    if (t.x + t.width > t.pageW - rightMargin) {
      issues.push(
        `Page ${t.pageIndex + 1}: "${t.text}" ends at ${(t.x + t.width).toFixed(1)}pt > ${(t.pageW - rightMargin).toFixed(1)}pt (pageW=${t.pageW.toFixed(1)})`
      );
    }
  }
  return issues;
}

async function createSampleMultiCourierPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const labels = [
    { awb: '5894372820', oid: '6283749214', sku: 'MSH-SAR-RED-FS', size: 'FS', qty: 2, courier: 'Delhivery' },
    { awb: '5894372819', oid: '6283749213', sku: 'MSH-KRT-BLU-XL', size: 'XL', qty: 1, courier: 'Valmo Courier' },
    { awb: '5894372821', oid: '6283749215', sku: 'MSH-TSH-GRN-M', size: 'M', qty: 3, courier: 'ValmoPlus Express' }
  ];
  for (const l of labels) {
    const p = doc.addPage([288, 432]);
    p.drawText('MEESHO', { x: 20, y: 390, size: 18 });
    p.drawText(`AWB No: ${l.awb}`, { x: 20, y: 340, size: 12 });
    p.drawText(`Order ID: ${l.oid}`, { x: 20, y: 310, size: 10 });
    p.drawText(`SKU: ${l.sku}`, { x: 20, y: 290, size: 10 });
    p.drawText(`Size: ${l.size}`, { x: 20, y: 270, size: 10 });
    p.drawText(`Qty: ${l.qty}`, { x: 20, y: 250, size: 10 });
    p.drawText(`Courier Partner: ${l.courier}`, { x: 20, y: 230, size: 10 });
  }
  return doc.save();
}

describe('PDF Output Layout — Zero Overlaps & Zero Right-Edge Overflows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('SmartLabel manifest PDF: courier zebra bars never slice across SKU rows', async () => {
    const sampleBytes = await createSampleMultiCourierPdf();
    const capture = capturePdfDraws();
    try {
      const res = await processLabelFiles(
        [
          {
            name: 'sample.pdf',
            arrayBuffer: async () => sampleBytes.slice().buffer
          }
        ],
        {
          preset: '4x6',
          withManifest: true,
          valmoPlusAsValmo: false,
          stampSku: true,
          multiQtyGuard: true,
          isFree: true
        }
      );

      if (process.env.SAVE_PDF_PREVIEW_PATH) {
        writeFileSync(process.env.SAVE_PDF_PREVIEW_PATH, res.pdfBytes);
      }

      expect(findTextOverlaps(capture.texts)).toEqual([]);
      expect(findPartialBarCollisions(capture.texts, capture.rects)).toEqual([]);
      expect(findRightEdgeOverflows(capture.texts, 12)).toEqual([]);
    } finally {
      capture.restore();
    }
  });

  it('Claim Summary PDF: long fields, titles, and checklist rows never overlap or overflow', async () => {
    const capture = capturePdfDraws();
    try {
      await generateClaimSummaryPdf({
        claim: {
          awb: 'DELHIVERY-AWB-9988776655443322',
          orderId: 'OD-1234567890-9876543210-LONG',
          marketplace: 'Amazon',
          courier: 'Xpressbees',
          sku: 'LONG-PREMIUM-COTTON-KURTI-MAROON-XXL-PACK2',
          qty: 3,
          flagReason: 'Wrong/Swapped item',
          returnScanAt: Date.now() - 3600_000,
          deadlineAt: Date.now() + 86_400_000 * 10,
          status: 'not_filed',
          notes: ''
        },
        dispatchRec: {
          awb: 'DELHIVERY-AWB-9988776655443322',
          orderId: 'OD-1234567890-9876543210-LONG',
          sku: 'LONG-PREMIUM-COTTON-KURTI-MAROON-XXL-PACK2',
          size: 'XXL',
          qty: 3,
          courier: 'Xpressbees',
          marketplace: 'Amazon',
          type: 'dispatch',
          startedAt: Date.now() - 86_400_000 * 4,
          endedAt: Date.now() - 86_400_000 * 4 + 45_000,
          durationSec: 45,
          videoBytes: 1_200_000,
          videoMime: 'video/mp4',
          photoBytes: 0,
          photoCollage: false,
          vaultPath: '',
          demo: false,
          flagged: false,
          weightGrams: 420,
          sealId: 'BAG-SEAL-99887766',
          sha256: 'a'.repeat(64)
        },
        returnRec: {
          awb: 'DELHIVERY-AWB-9988776655443322',
          orderId: 'OD-1234567890-9876543210-LONG',
          sku: 'LONG-PREMIUM-COTTON-KURTI-MAROON-XXL-PACK2',
          size: 'XXL',
          qty: 3,
          courier: 'Xpressbees',
          marketplace: 'Amazon',
          type: 'return',
          startedAt: Date.now() - 3600_000,
          endedAt: Date.now() - 3540_000,
          durationSec: 60,
          videoBytes: 1_500_000,
          videoMime: 'video/mp4',
          photoBytes: 0,
          photoCollage: false,
          vaultPath: '',
          demo: false,
          flagged: true,
          weightGrams: 180,
          sealId: 'BAG-SEAL-BROKEN',
          sha256: 'b'.repeat(64)
        },
        checklistRows: [
          {
            returnVideoId: 1,
            awb: 'DELHIVERY-AWB-9988776655443322',
            stepId: 's1',
            stepOrder: 1,
            title: 'Show all 6 sides of the sealed outer courier polybag and intact AWB shipping label clearly in the same frame',
            completed: true,
            completedAtOffsetSec: 5,
            timestamp: Date.now()
          }
        ],
        disputeText: 'Please review the attached uncut dispatch and return unboxing proof videos for this order.'
      });

      expect(findTextOverlaps(capture.texts)).toEqual([]);
      expect(findPartialBarCollisions(capture.texts, capture.rects)).toEqual([]);
      expect(findRightEdgeOverflows(capture.texts, 36)).toEqual([]);
    } finally {
      capture.restore();
    }
  });

  it('BSA Section 63 Draft PDF: long metadata values stay inside the table box', async () => {
    vi.spyOn(licenseService, 'assertPlanFeature').mockResolvedValue(undefined as any);
    const capture = capturePdfDraws();
    try {
      await generateBsaSection63DraftPdf({
        awb: 'DELHIVERY-AWB-9988776655443322',
        orderId: 'OD-99887766554433221100',
        sku: 'SUPER-LONG-SKU-IDENTIFIER-MAROON-XXL',
        fileName: 'Return_Video_DELHIVERY-AWB-9988776655443322_Take12_Final.mp4',
        fileBytes: 42_500_123,
        recordedAt: Date.now(),
        sha256: 'c'.repeat(64),
        prevHash: 'd'.repeat(64),
        custodianName: 'Shri Ramesh Kumar Sharma Enterprises Private Limited Warehouse Unit 4'
      });

      expect(findTextOverlaps(capture.texts)).toEqual([]);
      expect(findRightEdgeOverflows(capture.texts, 38)).toEqual([]);
    } finally {
      capture.restore();
    }
  });

  it('Handover Custody PDF: table rows, headers, and long notes never overlap or overflow', async () => {
    vi.spyOn(licenseService, 'assertPlanFeature').mockResolvedValue(undefined as any);
    const capture = capturePdfDraws();
    try {
      await generateHandoverCustodyPdf({
        courier: 'Delhivery Express',
        agentName: 'Vikram Singh',
        agentPhone: '9988776655',
        agentIdCode: 'DEL-88412',
        labels: Array.from({ length: 45 }, (_, idx) => ({
          awb: `AWB-${String(idx).padStart(10, '0')}`,
          orderId: `ORD-${String(idx).padStart(10, '0')}`,
          sku: `SKU-ITEM-PACK-${idx}-XL`,
          qty: 2
        })),
        notes: 'All forty-five parcels were physically scanned and handed over inside sealed tamper-evident woven sacks at Gate 3 in good outer condition.'
      });

      expect(findTextOverlaps(capture.texts)).toEqual([]);
      expect(findPartialBarCollisions(capture.texts, capture.rects)).toEqual([]);
      expect(findRightEdgeOverflows(capture.texts, 36)).toEqual([]);
      // Every page (not just the last page) must include the footer
      const pageCount = new Set(capture.texts.map((t) => t.pageIndex)).size;
      const footerCount = capture.texts.filter((t) => t.text.includes('Zero cloud upload.')).length;
      expect(footerCount).toBe(pageCount);
    } finally {
      capture.restore();
    }
  });

  it('Weight Dispute PDF: long values stay inside the summary box and wrap cleanly', async () => {
    vi.spyOn(licenseService, 'assertPlanFeature').mockResolvedValue(undefined as any);
    const capture = capturePdfDraws();
    try {
      await generateWeightDisputePdf({
        awb: 'DELHIVERY-AWB-9988776655443322-EXTRA-LONG',
        orderId: 'OD-99887766554433221100-LONG-ORDER-ID-XYZ',
        courier: 'Xpressbees Surface Heavy',
        lengthCm: 25,
        widthCm: 20,
        heightCm: 10,
        actualGrams: 420,
        billedGrams: 1200,
        divisor: 5000,
        billingSlabGrams: 500,
        ratePerSlabPaise: 4500,
        sha256: 'e'.repeat(64),
        notes: 'Measured on calibrated bench scale before taping.'
      });

      expect(findTextOverlaps(capture.texts)).toEqual([]);
      expect(findRightEdgeOverflows(capture.texts, 38)).toEqual([]);
    } finally {
      capture.restore();
    }
  });

  it('Claim Summary PDF: strips CRLF/tab/null control chars without crashing WinAnsi encoding', async () => {
    const bytes = await generateClaimSummaryPdf({
      claim: {
        awb: 'AWB\tCTRL\r\n123',
        orderId: 'ORD\0TEST',
        marketplace: 'Meesho',
        courier: 'Delhivery',
        sku: 'SKU-1',
        qty: 1,
        flagReason: 'Damaged',
        returnScanAt: Date.now() - 3600_000,
        deadlineAt: Date.now() + 86_400_000,
        status: 'not_filed',
        notes: ''
      },
      disputeText: 'Line one\r\nLine\twith\ttabs\r\nLine three\0end'
    });
    expect(bytes.byteLength).toBeGreaterThan(500);
  });

  it('SmartLabel grid4 on rotated 90-degree page emits 1 invoice page and upright quadrants', async () => {
    vi.spyOn(licenseService, 'assertPlanFeature').mockResolvedValue(undefined as any);
    const { degrees } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    const p = doc.addPage([842, 595]);
    p.setRotation(degrees(90));
    // Draw 4 quadrant labels with minimal text
    p.drawText('MEESHO AWB No: 1111111111 Order ID: 1001 SKU: S1 Qty: 1 Delhivery', { x: 40, y: 500, size: 10 });
    p.drawText('MEESHO AWB No: 2222222222 Order ID: 1002 SKU: S2 Qty: 1 Delhivery', { x: 460, y: 500, size: 10 });
    p.drawText('MEESHO AWB No: 3333333333 Order ID: 1003 SKU: S3 Qty: 1 Delhivery', { x: 40, y: 200, size: 10 });
    p.drawText('MEESHO AWB No: 4444444444 Order ID: 1004 SKU: S4 Qty: 1 Delhivery', { x: 460, y: 200, size: 10 });
    const bytes = await doc.save();

    const res = await processLabelFiles(
      [{ name: 'rot.pdf', arrayBuffer: async () => bytes.slice().buffer }],
      {
        preset: 'grid4',
        withManifest: false,
        valmoPlusAsValmo: false,
        stampSku: true,
        multiQtyGuard: false,
        invoiceMode: 'keep_after',
        isFree: false
      }
    );
    const outDoc = await PDFDocument.load(res.pdfBytes);
    // 4 cropped quadrants + 1 deduplicated invoice page = 5 pages (never 8!)
    expect(outDoc.getPageCount()).toBe(5);
  });
});
