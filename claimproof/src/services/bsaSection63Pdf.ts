/* SABOOT Suite — Draft Section 63 Bharatiya Sakshya Adhiniyam, 2023 (BSA) Certificate PDF.
 *
 * IMPORTANT LEGAL GUARDRAIL:
 * Always clearly labeled as a DRAFT TEMPLATE requiring legal counsel review before
 * any court, tribunal, or consumer-forum filing. Never claims automatic admissibility.
 */

import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { assertPlanFeature } from './licenseService';

export interface BsaSection63Input {
  awb: string;
  orderId: string;
  sku?: string;
  fileName: string;
  fileBytes: number;
  recordedAt: number;
  sha256: string;
  prevHash?: string;
  deviceDescription?: string;
  custodianName?: string;
}

function ascii(s: string): string {
  return (s || '').replace(/[^\x20-\x7E]/g, ' ');
}

export async function generateBsaSection63DraftPdf(
  input: BsaSection63Input
): Promise<Uint8Array> {
  await assertPlanFeature('bsaSection63Cert');
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 38;
  const contentW = pageW - margin * 2;

  const dark = rgb(0.08, 0.08, 0.09);
  const muted = rgb(0.35, 0.33, 0.3);
  const gold = rgb(0.79, 0.64, 0.36);
  const warnBg = rgb(0.99, 0.96, 0.89);
  const warnBorder = rgb(0.79, 0.51, 0.18);
  const boxBg = rgb(0.96, 0.95, 0.93);
  const border = rgb(0.78, 0.76, 0.72);

  const page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;

  // Header
  page.drawRectangle({ x: margin, y: y - 44, width: contentW, height: 44, color: dark });
  page.drawText('DRAFT CERTIFICATE - SECTION 63(4), BHARATIYA SAKSHYA ADHINIYAM, 2023', {
    x: margin + 12,
    y: y - 19,
    size: 10.5,
    font: helvBold,
    color: gold
  });
  page.drawText('SCHEDULE TWO-PART ELECTRONIC RECORD TEMPLATE (PART A + PART B)', {
    x: margin + 12,
    y: y - 34,
    size: 8,
    font: helv,
    color: rgb(0.95, 0.94, 0.91)
  });
  y -= 56;

  // Prominent Legal Disclaimer Banner
  page.drawRectangle({
    x: margin,
    y: y - 30,
    width: contentW,
    height: 30,
    color: warnBg,
    borderColor: warnBorder,
    borderWidth: 1
  });
  const fitText = (raw: string, font: typeof helv, size: number, maxW: number): string => {
    const safe = ascii(raw);
    if (font.widthOfTextAtSize(safe, size) <= maxW) return safe;
    let out = safe;
    while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}...`;
  };

  page.drawText(
    fitText(
      'DRAFT TEMPLATE ONLY - NOT LEGAL ADVICE. Verify fields, wording, and Part B expert requirements with legal counsel.',
      helvBold,
      7.4,
      contentW - 20
    ),
    { x: margin + 10, y: y - 19, size: 7.4, font: helvBold, color: dark }
  );
  y -= 44;

  // PART A — Custodian
  page.drawText('PART A - TO BE FILLED AND SIGNED BY CUSTODIAN / PARTY', {
    x: margin,
    y,
    size: 10,
    font: helvBold,
    color: dark
  });
  y -= 14;

  const deviceStr =
    input.deviceDescription ||
    (typeof navigator !== 'undefined' ? navigator.userAgent : 'Local Workstation Browser');

  const partARows: [string, string][] = [
    ['Custodian / Seller Name', input.custodianName || '____________________________________'],
    ['Order ID / AWB / SKU', `${input.orderId || '-'}  /  ${input.awb}  /  ${input.sku || '-'}`],
    ['Software / Application', `${BRAND.name} (Local-First Browser Capture, Zero Cloud)`],
    ['Device / Environment', deviceStr.slice(0, 74)],
    ['Electronic Record File', `${input.fileName} (${input.fileBytes} bytes)`],
    ['Date & Time Recorded (IST)', formatIST(input.recordedAt)],
    ['Hash Algorithm', 'SHA-256 (Web Crypto SubtleCrypto, 64-character hex)'],
    ['SHA-256 Hash Value', input.sha256 || '(Compute before filing)'],
    ['Previous Chain Hash', input.prevHash || 'GENESIS']
  ];

  const rowH = 19;
  const tableH = partARows.length * rowH + 10;
  page.drawRectangle({
    x: margin,
    y: y - tableH,
    width: contentW,
    height: tableH,
    color: boxBg,
    borderColor: border,
    borderWidth: 0.7
  });

  let ry = y - 15;
  for (const [label, value] of partARows) {
    const valFont = label.includes('Hash') ? mono : helv;
    const valSize = label.includes('Hash Value') || label.includes('Chain') ? 6.6 : 8;
    page.drawText(fitText(label, helvBold, 8, 134), {
      x: margin + 10,
      y: ry,
      size: 8,
      font: helvBold,
      color: muted
    });
    page.drawText(fitText(value, valFont, valSize, contentW - 160), {
      x: margin + 150,
      y: ry,
      size: valSize,
      font: valFont,
      color: dark
    });
    ry -= rowH;
  }
  y -= tableH + 14;

  page.drawText(
    'Draft declaration: The electronic record identified above was produced by the local computer system operated regularly',
    { x: margin, y, size: 8, font: helv, color: muted }
  );
  y -= 11;
  page.drawText(
    'in ordinary fulfillment activity. To the best of my knowledge, it has remained unaltered, matching the SHA-256 digest above.',
    { x: margin, y, size: 8, font: helv, color: muted }
  );
  y -= 32;
  page.drawText('Signature of Custodian: ___________________________    Date (IST): ____________________', {
    x: margin,
    y,
    size: 8.5,
    font: helvBold,
    color: dark
  });
  y -= 14;
  page.drawText('Designation / Business Name / Seal: __________________________________________________', {
    x: margin,
    y,
    size: 8,
    font: helv,
    color: muted
  });
  y -= 32;

  // PART B — Expert (Blank Ready Template)
  page.drawLine({
    start: { x: margin, y: y + 8 },
    end: { x: pageW - margin, y: y + 8 },
    thickness: 0.8,
    color: border
  });
  page.drawText('PART B - TO BE FILLED BY INDEPENDENT EXPERT (WHERE REQUIRED)', {
    x: margin,
    y: y - 8,
    size: 10,
    font: helvBold,
    color: dark
  });
  y -= 26;

  const partBFields = [
    'Expert Name & Qualification : ______________________________________________________',
    'Organization / Lab          : ______________________________________________________',
    'Device / Source Examined    : ______________________________________________________',
    'Hash Algorithm Verified     : SHA-256',
    'Computed SHA-256 Hash       : ______________________________________________________',
    'Matches Part A Hash?        : [  ] YES    [  ] NO   (Remarks: ______________________)',
    'Expert Signature & Stamp    : ___________________________   Date (IST): _____________'
  ];

  const bBoxH = partBFields.length * 24 + 14;
  page.drawRectangle({
    x: margin,
    y: y - bBoxH,
    width: contentW,
    height: bBoxH,
    color: rgb(1, 1, 1),
    borderColor: border,
    borderWidth: 0.7
  });

  let by = y - 20;
  for (const line of partBFields) {
    page.drawText(line, { x: margin + 12, y: by, size: 8, font: mono, color: dark });
    by -= 24;
  }

  page.drawText(
    ascii(`Generated locally by ${BRAND.name} (${BRAND.domain}) on ${formatIST(Date.now())} - Verify with counsel.`),
    { x: margin, y: 20, size: 7.4, font: helv, color: muted }
  );

  return pdfDoc.save();
}
