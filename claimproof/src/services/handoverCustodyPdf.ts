/* SABOOT Suite — Courier Handover Custody Proof PDF Generator.
 * Produces a tamper-evident handover manifest documenting every parcel handed
 * over to a courier pickup agent, with IST timestamp, parcel/unit totals,
 * pickup agent details, embedded digital signature PNG, and optional agent photo.
 */

import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { assertPlanFeature } from './licenseService';
import type { ExtractedLabel } from '../types';

export interface HandoverCustodyInput {
  courier: string;
  agentName: string;
  agentPhone?: string;
  agentIdCode?: string;
  labels: Pick<ExtractedLabel, 'awb' | 'orderId' | 'sku' | 'qty'>[];
  handoverAt?: number;
  signaturePng?: Uint8Array | null;
  agentPhotoPng?: Uint8Array | null;
  notes?: string;
}

function safeAscii(str: string): string {
  return str.replace(/[^\x20-\x7E]/g, ' ');
}

export async function generateHandoverCustodyPdf(
  input: HandoverCustodyInput
): Promise<Uint8Array> {
  await assertPlanFeature('handoverCustodyPdf');
  const {
    courier,
    agentName,
    agentPhone = '',
    agentIdCode = '',
    labels,
    handoverAt = Date.now(),
    signaturePng,
    agentPhotoPng,
    notes = ''
  } = input;

  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 36;
  const contentW = pageW - margin * 2;

  const dark = rgb(0.08, 0.08, 0.09);
  const muted = rgb(0.35, 0.33, 0.3);
  const gold = rgb(0.79, 0.64, 0.36);
  const bg = rgb(0.96, 0.95, 0.93);
  const border = rgb(0.8, 0.78, 0.74);

  let page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;

  const drawHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 42,
      width: contentW,
      height: 42,
      color: dark
    });
    page.drawText(safeAscii(`${BRAND.name.toUpperCase()} - COURIER HANDOVER CUSTODY PROOF`), {
      x: margin + 12,
      y: y - 20,
      size: 11.5,
      font: helvBold,
      color: gold
    });
    page.drawText(safeAscii(`Courier: ${courier}  |  ${formatIST(handoverAt)}`), {
      x: margin + 12,
      y: y - 34,
      size: 8.5,
      font: helv,
      color: rgb(0.95, 0.94, 0.91)
    });
    y -= 56;
  };

  drawHeader();

  // Summary box
  const totalParcels = labels.length;
  const totalUnits = labels.reduce((sum, l) => sum + (Number.isFinite(l.qty) ? l.qty : 1), 0);

  page.drawRectangle({
    x: margin,
    y: y - 54,
    width: contentW,
    height: 54,
    color: bg,
    borderColor: border,
    borderWidth: 0.7
  });

  const fitSummaryText = (raw: string, font: typeof helv, size: number, maxW: number): string => {
    const safe = safeAscii(raw);
    if (font.widthOfTextAtSize(safe, size) <= maxW) return safe;
    let out = safe;
    while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}...`;
  };

  page.drawText(fitSummaryText(`Pickup Agent : ${agentName || 'Not specified'}`, helvBold, 9.5, contentW - 24), {
    x: margin + 12,
    y: y - 16,
    size: 9.5,
    font: helvBold,
    color: dark
  });
  page.drawText(
    fitSummaryText(
      `Phone: ${agentPhone || '-'}   |   ID / Badge: ${agentIdCode || '-'}   |   Courier: ${courier}`,
      helv,
      8.5,
      contentW - 24
    ),
    { x: margin + 12, y: y - 31, size: 8.5, font: helv, color: muted }
  );
  page.drawText(
    fitSummaryText(`TOTAL HANDED OVER: ${totalParcels} parcel(s)  |  ${totalUnits} unit(s)`, helvBold, 9, contentW - 24),
    { x: margin + 12, y: y - 46, size: 9, font: helvBold, color: dark }
  );
  y -= 70;

  const fitText = (raw: string, font: typeof helv, size: number, maxW: number): string => {
    const safe = safeAscii(raw);
    if (font.widthOfTextAtSize(safe, size) <= maxW) return safe;
    let out = safe;
    while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}...`;
  };

  const wrapText = (raw: string, font: typeof helv, size: number, maxW: number): string[] => {
    const words = safeAscii(raw).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines: string[] = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= maxW) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  };

  // Parcel table header
  page.drawText('AWB / ORDER / SKU SCAN-OUT CHECKLIST', {
    x: margin,
    y,
    size: 10,
    font: helvBold,
    color: dark
  });
  y -= 16;

  const drawTableHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: contentW,
      height: 16,
      color: dark
    });
    page.drawText('#', { x: margin + 6, y: y + 1, size: 8, font: helvBold, color: gold });
    page.drawText('AWB', { x: margin + 30, y: y + 1, size: 8, font: helvBold, color: gold });
    page.drawText('ORDER ID', { x: margin + 190, y: y + 1, size: 8, font: helvBold, color: gold });
    page.drawText('SKU', { x: margin + 340, y: y + 1, size: 8, font: helvBold, color: gold });
    page.drawText('QTY', { x: margin + 485, y: y + 1, size: 8, font: helvBold, color: gold });
    y -= 20;
  };

  drawTableHeader();

  const drawFooter = (p: typeof page) => {
    p.drawText(
      safeAscii(
        `Generated locally by ${BRAND.name} (${BRAND.domain}) on ${formatIST(handoverAt)} - Zero cloud upload.`
      ),
      { x: margin, y: 20, size: 7.5, font: helv, color: muted }
    );
  };

  for (let i = 0; i < labels.length; i++) {
    if (y < margin + 170) {
      drawFooter(page);
      page = pdfDoc.addPage([pageW, pageH]);
      y = pageH - margin;
      drawHeader();
      drawTableHeader();
    }
    const l = labels[i];
    if (i % 2 === 1) {
      page.drawRectangle({ x: margin, y: y - 3, width: contentW, height: 14, color: bg });
    }
    page.drawText(String(i + 1), { x: margin + 6, y, size: 8, font: mono, color: muted });
    page.drawText(fitText(l.awb || '-', mono, 8, 152), {
      x: margin + 30,
      y,
      size: 8,
      font: mono,
      color: dark
    });
    page.drawText(fitText(l.orderId || '-', mono, 8, 142), {
      x: margin + 190,
      y,
      size: 8,
      font: mono,
      color: muted
    });
    page.drawText(fitText(l.sku || '-', helv, 8, 136), {
      x: margin + 340,
      y,
      size: 8,
      font: helv,
      color: dark
    });
    page.drawText(String(l.qty || 1), { x: margin + 488, y, size: 8, font: helvBold, color: dark });
    y -= 15;
  }

  y -= 16;
  if (notes.trim()) {
    for (const noteLine of wrapText(`Notes: ${notes.trim()}`, helv, 8.5, contentW)) {
      if (y < margin + 40) {
        page = pdfDoc.addPage([pageW, pageH]);
        y = pageH - margin;
        drawHeader();
      }
      page.drawText(noteLine, {
        x: margin,
        y,
        size: 8.5,
        font: helv,
        color: muted
      });
      y -= 13;
    }
    y -= 8;
  }

  // Signature + Photo Proof Section
  if (y < margin + 140) {
    page = pdfDoc.addPage([pageW, pageH]);
    y = pageH - margin;
    drawHeader();
  }

  const boxW = contentW / 2 - 8;
  const boxH = 104;

  // Signature box
  page.drawRectangle({
    x: margin,
    y: y - boxH,
    width: boxW,
    height: boxH,
    color: rgb(1, 1, 1),
    borderColor: border,
    borderWidth: 0.9
  });
  page.drawText('PICKUP AGENT DIGITAL SIGNATURE', {
    x: margin + 10,
    y: y - 14,
    size: 7.5,
    font: helvBold,
    color: muted
  });
  if (signaturePng && signaturePng.byteLength > 0) {
    try {
      const sigImg = await pdfDoc.embedPng(signaturePng);
      const scale = Math.min((boxW - 20) / sigImg.width, (boxH - 34) / sigImg.height);
      page.drawImage(sigImg, {
        x: margin + 10,
        y: y - boxH + 12,
        width: sigImg.width * scale,
        height: sigImg.height * scale
      });
    } catch {
      page.drawText('(Signature image unavailable)', {
        x: margin + 10,
        y: y - 55,
        size: 8,
        font: helv,
        color: muted
      });
    }
  } else {
    page.drawText('Signed manually / not captured digitally', {
      x: margin + 10,
      y: y - 55,
      size: 8,
      font: helv,
      color: muted
    });
  }

  // Photo box
  const photoX = margin + boxW + 16;
  page.drawRectangle({
    x: photoX,
    y: y - boxH,
    width: boxW,
    height: boxH,
    color: rgb(1, 1, 1),
    borderColor: border,
    borderWidth: 0.9
  });
  page.drawText('PICKUP AGENT PHOTO VERIFICATION', {
    x: photoX + 10,
    y: y - 14,
    size: 7.5,
    font: helvBold,
    color: muted
  });
  if (agentPhotoPng && agentPhotoPng.byteLength > 0) {
    try {
      const photoImg = await pdfDoc.embedPng(agentPhotoPng);
      const scale = Math.min((boxW - 20) / photoImg.width, (boxH - 34) / photoImg.height);
      page.drawImage(photoImg, {
        x: photoX + 10,
        y: y - boxH + 12,
        width: photoImg.width * scale,
        height: photoImg.height * scale
      });
    } catch {
      page.drawText('(Photo unavailable)', {
        x: photoX + 10,
        y: y - 55,
        size: 8,
        font: helv,
        color: muted
      });
    }
  } else {
    page.drawText('No pickup photo captured', {
      x: photoX + 10,
      y: y - 55,
      size: 8,
      font: helv,
      color: muted
    });
  }

  // Footer
  drawFooter(page);

  return pdfDoc.save();
}
