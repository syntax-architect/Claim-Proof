/* SABOOT Suite — 1-Click Courier Weight Dispute Evidence Pack PDF.
 * Bundles box dimensions, dead weight, volumetric weight calculation (divisor
 * explicitly marked UNVERIFIED per Rule 9), billed weight, overcharge gap in
 * integer paise, optional scale photo PNG, SHA-256 digest, and dispute letter.
 */

import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { computeVolumetricAudit, type VolumetricInput } from '../config/volumetricDivisors';
import { assertPlanFeature } from './licenseService';

export interface WeightDisputePdfInput extends VolumetricInput {
  awb: string;
  orderId?: string;
  courier?: string;
  sha256?: string;
  scalePhotoPng?: Uint8Array | null;
  notes?: string;
}

function ascii(s: string): string {
  return (s || '').replace(/[^\x20-\x7E]/g, ' ');
}

function fmtRs(paise: number): string {
  const rs = (paise / 100).toFixed(2);
  return `Rs. ${rs}`;
}

export async function generateWeightDisputePdf(
  input: WeightDisputePdfInput
): Promise<Uint8Array> {
  await assertPlanFeature('volumetricWeight');
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const audit = computeVolumetricAudit(input);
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
  const bg = rgb(0.96, 0.95, 0.93);
  const border = rgb(0.8, 0.78, 0.74);

  const page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;

  page.drawRectangle({ x: margin, y: y - 42, width: contentW, height: 42, color: dark });
  page.drawText('COURIER WEIGHT DISCREPANCY EVIDENCE PACK', {
    x: margin + 12,
    y: y - 20,
    size: 11.5,
    font: helvBold,
    color: gold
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
      `AWB: ${input.awb}  |  Courier: ${input.courier || '-'}  |  ${formatIST(Date.now())}`,
      helv,
      8,
      contentW - 24
    ),
    { x: margin + 12, y: y - 34, size: 8, font: helv, color: rgb(0.95, 0.94, 0.91) }
  );
  y -= 58;

  const rows: [string, string][] = [
    ['AWB / Order ID', `${input.awb}  /  ${input.orderId || '-'}`],
    ['Dimensions (L x W x H cm)', `${input.lengthCm} x ${input.widthCm} x ${input.heightCm} cm`],
    ['Volumetric Divisor', `${audit.divisor} (UNVERIFIED - check carrier rate card)`],
    ['Billing Slab Step', `${audit.billingSlabGrams} g (UNVERIFIED - check carrier rate card)`],
    ['Calculated Volumetric Weight', `${audit.volumetricGrams} g`],
    ['Actual Dead Weight', `${audit.actualGrams} g`],
    ['Raw Chargeable Weight (Max)', `${audit.rawChargeableGrams} g`],
    ['Expected Billed Slab', `${audit.expectedBilledSlabGrams} g`],
    ['Courier Billed Weight / Slab', `${audit.billedGrams} g  (slab: ${audit.actualBilledSlabGrams} g)`],
    ['Overcharged Slabs', `${audit.overchargedSlabs}`],
    [
      'Estimated Overcharge Fee',
      audit.ratePerSlabPaise > 0
        ? `${fmtRs(audit.estimatedOverchargePaise)} (@ ${fmtRs(audit.ratePerSlabPaise)}/slab)`
        : audit.overchargedSlabs === 0
          ? 'Rs. 0.00 (same slab)'
          : 'Enter rate/slab from carrier card'
    ],
    ['SHA-256 Digest', input.sha256 || '-']
  ];

  const boxH = rows.length * 19 + 12;
  page.drawRectangle({
    x: margin,
    y: y - boxH,
    width: contentW,
    height: boxH,
    color: bg,
    borderColor: border,
    borderWidth: 0.7
  });

  let ry = y - 16;
  for (const [k, v] of rows) {
    const valFont = k === 'SHA-256 Digest' ? mono : helv;
    const valSize = k === 'SHA-256 Digest' ? 6.6 : 8.2;
    page.drawText(fitText(k, helvBold, 8, 174), {
      x: margin + 10,
      y: ry,
      size: 8,
      font: helvBold,
      color: muted
    });
    page.drawText(fitText(v, valFont, valSize, contentW - 200), {
      x: margin + 190,
      y: ry,
      size: valSize,
      font: valFont,
      color: dark
    });
    ry -= 19;
  }
  y -= boxH + 18;

  page.drawText('DISPUTE SUMMARY LETTER', {
    x: margin,
    y,
    size: 10,
    font: helvBold,
    color: dark
  });
  y -= 16;

  const letterLines = [
    `Respected Billing & Weight Dispute Team,`,
    `Please review the billed weight for AWB ${input.awb}${input.orderId ? ` (Order ${input.orderId})` : ''}.`,
    `Measured dead weight is ${audit.actualGrams} g and box dimensions are ${input.lengthCm}x${input.widthCm}x${input.heightCm} cm`,
    `(volumetric weight: ${audit.volumetricGrams} g using divisor ${audit.divisor}, marked UNVERIFIED pending rate card).`,
    audit.isOvercharged
      ? `Rounding to ${audit.billingSlabGrams} g slabs (UNVERIFIED): expected ${audit.expectedBilledSlabGrams} g slab vs billed ${audit.actualBilledSlabGrams} g slab (${audit.overchargedSlabs} overcharged slab${audit.overchargedSlabs === 1 ? '' : 's'}).`
      : `Rounding to ${audit.billingSlabGrams} g slabs (UNVERIFIED): raw difference falls inside the same ${audit.billingSlabGrams} g slab (0 overcharged slabs, Rs. 0.00).`,
    input.notes?.trim() ? `Notes: ${input.notes.trim()}` : '',
    `Kindly review and adjust the excess shipping weight charge accordingly. Thank you.`
  ].filter(Boolean);

  const wrapPdfLine = (raw: string, maxW: number, size: number): string[] => {
    const words = ascii(raw).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines: string[] = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (helv.widthOfTextAtSize(candidate, size) <= maxW) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  };

  let activePage = page;
  const drawFooter = (p: typeof page) => {
    p.drawText(
      ascii(`Generated locally by ${BRAND.name} (${BRAND.domain}) - Zero cloud upload.`),
      { x: margin, y: 20, size: 7.4, font: helv, color: muted }
    );
  };

  for (const rawLine of letterLines) {
    for (const wrapped of wrapPdfLine(rawLine, contentW, 8.5)) {
      if (y - 14 < margin + 24) {
        drawFooter(activePage);
        activePage = pdfDoc.addPage([pageW, pageH]);
        y = pageH - margin;
      }
      activePage.drawText(wrapped, { x: margin, y, size: 8.5, font: helv, color: dark });
      y -= 14;
    }
  }

  if (input.scalePhotoPng && input.scalePhotoPng.byteLength > 0) {
    y -= 14;
    try {
      const img = await pdfDoc.embedPng(input.scalePhotoPng);
      const scale = Math.min(contentW / img.width, 220 / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      if (y - drawH < margin + 24) {
        drawFooter(activePage);
        activePage = pdfDoc.addPage([pageW, pageH]);
        y = pageH - margin;
      }
      activePage.drawImage(img, {
        x: margin,
        y: y - drawH,
        width: drawW,
        height: drawH
      });
    } catch {
      /* ignore invalid PNG */
    }
  }

  drawFooter(activePage);

  return pdfDoc.save();
}
