// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { db } from '../db/schema';
import { FeatureLockedError } from '../services/licenseService';
import { extractAwb, processLabelFiles, toWinAnsiSafe } from '../services/pdfLabelProcessor';

async function buildSampleLabelPdf(opts?: {
  rotation?: number;
  sku?: string;
  price?: string;
}): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  page.drawText('Meesho Shipping Label', { x: 50, y: 780, size: 14, font, color: rgb(0, 0, 0) });
  page.drawText('AWB: 5894372819', { x: 50, y: 750, size: 12, font, color: rgb(0, 0, 0) });
  page.drawText('Order ID: 6283749213', { x: 50, y: 730, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText(`SKU: ${opts?.sku ?? 'MSH-KRT-BLU-XL'}`, {
    x: 50,
    y: 710,
    size: 11,
    font,
    color: rgb(0, 0, 0)
  });
  page.drawText('Size: XL', { x: 50, y: 690, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText('Qty: 1', { x: 50, y: 670, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText('Valmo Courier', { x: 50, y: 650, size: 11, font, color: rgb(0, 0, 0) });
  page.drawText(opts?.price ?? 'Rs. 499.00', { x: 50, y: 630, size: 11, font, color: rgb(0, 0, 0) });

  if (opts?.rotation) {
    page.setRotation(degrees(opts.rotation));
  }

  const bytes = await doc.save();
  return new File([bytes as BlobPart], 'meesho_sample.pdf', { type: 'application/pdf' });
}

describe('SmartLabel Free-tier cropping, WinAnsi safety & rotation handling', () => {
  beforeEach(async () => {
    await db.license_state.clear();
    localStorage.clear();
  });

  it('sanitizes Devanagari, rupee symbol, smart dashes, and emojis for WinAnsi fonts', () => {
    const raw = 'कुर्ता-लाल-XL · ₹499 — 2× pack 🔥';
    const safe = toWinAnsiSafe(raw);
    expect(safe).toContain('Rs.499');
    expect(safe).toContain('2x');
    expect(safe).toContain('|');
    expect(safe).toContain('-');
    // Must contain only WinAnsi-safe chars (0x20-0x7E, 0xA0-0xFF)
    expect(/^[\x20-\x7E\xA0-\xFF]*$/.test(safe)).toBe(true);
  });

  it('allows Free tier with default options (including default customSizeMm) to crop & export', async () => {
    const file = await buildSampleLabelPdf();
    const res = await processLabelFiles([file], {
      preset: '4x6',
      stampSku: true,
      multiQtyGuard: true,
      valmoPlusAsValmo: false,
      withManifest: true,
      isFree: true,
      invoiceMode: 'remove',
      // Default customSizeMm passed by SmartLabelWorkbench must NOT trigger Starter gate!
      customSizeMm: { widthMm: 76, heightMm: 102 }
    });
    expect(res.labels.length).toBe(1);
    expect(new TextDecoder().decode(res.pdfBytes.slice(0, 5))).toBe('%PDF-');
  });

  it('still blocks Free tier when selecting preset=custom or invoiceMode=keep_after', async () => {
    const file = await buildSampleLabelPdf();
    await expect(
      processLabelFiles([file], {
        preset: 'custom',
        stampSku: true,
        multiQtyGuard: true,
        valmoPlusAsValmo: false,
        withManifest: false,
        isFree: true,
        invoiceMode: 'remove',
        customSizeMm: { widthMm: 76, heightMm: 102 }
      })
    ).rejects.toBeInstanceOf(FeatureLockedError);

    await expect(
      processLabelFiles([file], {
        preset: '4x6',
        stampSku: true,
        multiQtyGuard: true,
        valmoPlusAsValmo: false,
        withManifest: false,
        isFree: true,
        invoiceMode: 'keep_after',
        customSizeMm: { widthMm: 76, heightMm: 102 }
      })
    ).rejects.toBeInstanceOf(FeatureLockedError);
  });

  it('exports 90-degree rotated marketplace label PDFs upright without crashing', async () => {
    const file = await buildSampleLabelPdf({ rotation: 90 });
    const res = await processLabelFiles([file], {
      preset: '4x6',
      stampSku: true,
      multiQtyGuard: true,
      valmoPlusAsValmo: false,
      withManifest: false,
      isFree: true,
      invoiceMode: 'remove'
    });
    expect(res.labels.length).toBe(1);
    const outDoc = await PDFDocument.load(res.pdfBytes);
    expect(outDoc.getPageCount()).toBe(1);
    const size = outDoc.getPage(0).getSize();
    expect(size.width).toBeGreaterThan(0);
    expect(size.height).toBeGreaterThan(0);
    expect(outDoc.getPage(0).getRotation().angle).toBe(0);
  });

  it('skips phone/mobile/GSTIN/PIN lines in extractAwb numeric fallback', () => {
    const labelWithPhoneOnly = [
      'Meesho Shipping Label',
      'Customer: Test Buyer',
      'Phone: 9876543210',
      'Mobile: 9123456789',
      'Tel: 01123456789',
      'GSTIN: 271234567890',
      'PIN: 11000100'
    ].join('\n');
    expect(extractAwb(labelWithPhoneOnly).awb).toBe('');

    const labelWithFallbackAwb = [
      'Meesho Shipping Label',
      'Mobile: 9876543210',
      '589437281912'
    ].join('\n');
    expect(extractAwb(labelWithFallbackAwb)).toEqual({ awb: '589437281912', confidence: 0.7 });
  });
});
