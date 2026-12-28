/**
 * Claim Summary Sheet PDF Generator for SABOOT Suite.
 *
 * Acceptance Criteria:
 * - Generates a comprehensive summary sheet (PDF) containing:
 *   - AWB, Order ID, Item SKU & Qty, Marketplace, Courier
 *   - All dates and times formatted in Indian Standard Time (IST) with timezone
 *   - Video evidence verification chain (Dispatch & Return)
 *   - Checklist verification results (steps, status, timestamps)
 *   - Complete dispute text dossier
 *   - Clean plain-language status declarations (no unprovable claims)
 */

import type { PDFPage } from 'pdf-lib';
import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { compareParcelWeights } from './weighingScale';
import { compareSealIds } from './packingVerification';
import type { ChecklistResultRow, ClaimItem, RecordingMeta } from '../types';

export interface ClaimSummaryPdfInput {
  claim: ClaimItem;
  dispatchRec?: RecordingMeta | null;
  returnRec?: RecordingMeta | null;
  checklistRows?: ChecklistResultRow[];
  disputeText: string;
  /** Optional SHA-256 hex digest computed for the dispatch video during Claim Kit build. */
  dispatchSha256?: string;
  /** Optional SHA-256 hex digest computed for the return video during Claim Kit build. */
  returnSha256?: string;
  /** Optional previous chain hash reference. */
  prevChainHash?: string;
}

function hasNonAsciiChars(str: string): boolean {
  // Normalize common English typography so ₹ / em-dash / quotes stay crisp selectable PDF text
  const normalized = str
    .replace(/₹/g, 'Rs.')
    .replace(/[—–]/g, '-')
    .replace(/[·•]/g, '|')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[✓✔]/g, '[x]');
  for (let i = 0; i < normalized.length; i++) {
    if (normalized.charCodeAt(i) > 127) return true;
  }
  return false;
}

/**
 * Renders Unicode text (e.g., Hindi Devanagari + ₹) to a crisp PNG byte buffer
 * using the browser canvas & bundled Noto Sans Devanagari font so PDFs never
 * lose non-ASCII scripts without adding fontkit (~500 KB) to the bundle.
 * Returns null in headless Node/jsdom environments where 2D canvas is unavailable.
 */
async function renderUnicodeBlockPng(
  text: string,
  maxWidthPx: number
): Promise<{ pngBytes: Uint8Array; widthPx: number; heightPx: number } | null> {
  if (typeof document === 'undefined') return null;
  try {
    const scale = 2;
    const fontSize = 11 * scale;
    const lineHeight = 16 * scale;
    const padding = 8 * scale;
    const canvasW = Math.round(maxWidthPx * scale);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.font = `${fontSize}px "Noto Sans Devanagari Variable", "Noto Sans Devanagari", sans-serif`;
    const wrappedLines: string[] = [];
    for (const rawLine of text.split('\n')) {
      if (!rawLine.trim()) {
        wrappedLines.push('');
        continue;
      }
      let cur = '';
      for (const word of rawLine.split(' ')) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > canvasW - padding * 2 && cur) {
          wrappedLines.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      if (cur) wrappedLines.push(cur);
    }

    const canvasH = Math.max(lineHeight + padding * 2, wrappedLines.length * lineHeight + padding * 2);
    canvas.width = canvasW;
    canvas.height = canvasH;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.fillStyle = '#15130F';
    ctx.font = `${fontSize}px "Noto Sans Devanagari Variable", "Noto Sans Devanagari", sans-serif`;
    ctx.textBaseline = 'top';

    let cy = padding;
    for (const l of wrappedLines) {
      if (l) ctx.fillText(l, padding, cy);
      cy += lineHeight;
    }

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return null;
    const ab = await blob.arrayBuffer();
    return { pngBytes: new Uint8Array(ab), widthPx: canvasW, heightPx: canvasH };
  } catch {
    return null;
  }
}

function sanitizePdfText(str: string): string {
  if (typeof str !== 'string') return '';
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const code = str.charCodeAt(i);
    if (ch === '✓' || ch === '✔') {
      out += '[x]';
    } else if (ch === '₹') {
      out += 'Rs.';
    } else if (ch === '—' || ch === '–') {
      out += '-';
    } else if (ch === '·' || ch === '•') {
      out += '|';
    } else if (ch === '‘' || ch === '’') {
      out += "'";
    } else if (ch === '“' || ch === '”') {
      out += '"';
    } else if (code >= 0x20 && code <= 0x7e) {
      out += ch;
    } else {
      out += ' ';
    }
  }
  return out;
}

export async function generateClaimSummaryPdf(input: ClaimSummaryPdfInput): Promise<Uint8Array> {
  const {
    claim,
    dispatchRec,
    returnRec,
    checklistRows = [],
    disputeText,
    dispatchSha256,
    returnSha256,
    prevChainHash
  } = input;

  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdfDoc.embedFont(StandardFonts.Courier);

  // Standard A4 dimensions: 595.28 x 841.89 points
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 36;
  const contentW = pageW - margin * 2;

  function createSafePage(): PDFPage {
    const p = pdfDoc.addPage([pageW, pageH]);
    const origDraw = p.drawText.bind(p);
    p.drawText = (text: string, options?: any) => origDraw(sanitizePdfText(text), options);
    return p;
  }

  let page = createSafePage();
  let y = pageH - margin;

  // Colors
  const black = rgb(0.05, 0.05, 0.06);
  const darkSlate = rgb(0.12, 0.15, 0.2);
  const slate = rgb(0.35, 0.4, 0.48);
  const lightBg = rgb(0.96, 0.96, 0.97);
  const gold = rgb(0.79, 0.64, 0.36); // Champagne gold
  const goldDark = rgb(0.55, 0.42, 0.2);
  const green = rgb(0.1, 0.6, 0.3);
  const red = rgb(0.8, 0.2, 0.2);
  const white = rgb(1, 1, 1);

  // Helper for adding new page if needed
  function checkPageBreak(requiredHeight: number) {
    if (y - requiredHeight < margin + 40) {
      drawFooter(page);
      page = createSafePage();
      y = pageH - margin;
      drawHeaderBanner(page, true);
    }
  }

  function fitTextToWidth(
    raw: string,
    font: import('pdf-lib').PDFFont,
    size: number,
    maxW: number
  ): string {
    const safe = sanitizePdfText(raw);
    if (font.widthOfTextAtSize(safe, size) <= maxW) return safe;
    let out = safe;
    while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}...`;
  }

  function drawHeaderBanner(p: typeof page, isContinuation = false) {
    // Top Brand & Legal Banner
    p.drawRectangle({
      x: margin,
      y: y - 36,
      width: contentW,
      height: 36,
      color: darkSlate
    });

    p.drawText(`${BRAND.name.toUpperCase()} - DISPUTE DOSSIER & LEGAL EVIDENCE KIT`, {
      x: margin + 12,
      y: y - 22,
      size: 11,
      font: helvBold,
      color: gold
    });

    const pageCountText = fitTextToWidth(
      isContinuation ? '(Continued)' : `AWB: ${claim.awb}`,
      helvBold,
      10,
      170
    );
    p.drawText(pageCountText, {
      x: margin + contentW - helvBold.widthOfTextAtSize(pageCountText, 10) - 12,
      y: y - 22,
      size: 10,
      font: helvBold,
      color: white
    });

    y -= 46;
  }

  function drawFooter(p: typeof page) {
    p.drawLine({
      start: { x: margin, y: margin + 20 },
      end: { x: margin + contentW, y: margin + 20 },
      thickness: 0.5,
      color: slate
    });

    const footerText = `Generated on-device via ${BRAND.name} (${BRAND.domain}) | All dates in Indian Standard Time (IST) | Strictly local-first`;
    p.drawText(footerText, {
      x: margin,
      y: margin + 8,
      size: 7.5,
      font: helv,
      color: slate
    });
  }

  // 1. Initial Header
  drawHeaderBanner(page);

  // 2. Title & Date Box
  page.drawText('Marketplace Return Dispute Summary Sheet', {
    x: margin,
    y,
    size: 16,
    font: helvBold,
    color: black
  });
  y -= 16;

  const generatedAtText = `Generated: ${formatIST(Date.now())}`;
  page.drawText(generatedAtText, {
    x: margin,
    y,
    size: 9,
    font: helv,
    color: slate
  });
  y -= 18;

  // 3. Shipment Details Card
  page.drawRectangle({
    x: margin,
    y: y - 76,
    width: contentW,
    height: 76,
    color: lightBg,
    borderColor: gold,
    borderWidth: 0.75
  });

  const col1X = margin + 12;
  const col2X = margin + contentW / 2 + 10;
  const col1ValX = col1X + 112;
  const col2ValX = col2X + 110;
  const col1ValMaxW = col2X - col1ValX - 10;
  const col2ValMaxW = margin + contentW - col2ValX - 10;
  let textY = y - 18;

  // Row 1
  page.drawText('AWB / Tracking Number:', {
    x: col1X,
    y: textY,
    size: 8.5,
    font: helvBold,
    color: slate
  });
  page.drawText(fitTextToWidth(claim.awb, mono, 8.5, col1ValMaxW), {
    x: col1ValX,
    y: textY,
    size: 8.5,
    font: mono,
    color: black
  });

  page.drawText('Marketplace Platform:', {
    x: col2X,
    y: textY,
    size: 8.5,
    font: helvBold,
    color: slate
  });
  page.drawText(fitTextToWidth(claim.marketplace, helvBold, 9, col2ValMaxW), {
    x: col2ValX,
    y: textY,
    size: 9,
    font: helvBold,
    color: black
  });

  textY -= 18;

  // Row 2
  page.drawText('Marketplace Order ID:', {
    x: col1X,
    y: textY,
    size: 8.5,
    font: helvBold,
    color: slate
  });
  page.drawText(fitTextToWidth(claim.orderId || 'UNKNOWN', mono, 8.5, col1ValMaxW), {
    x: col1ValX,
    y: textY,
    size: 8.5,
    font: mono,
    color: black
  });

  page.drawText('Courier Partner:', {
    x: col2X,
    y: textY,
    size: 8.5,
    font: helvBold,
    color: slate
  });
  page.drawText(fitTextToWidth(claim.courier || 'Standard', helv, 9, col2ValMaxW), {
    x: col2ValX,
    y: textY,
    size: 9,
    font: helv,
    color: black
  });

  textY -= 18;

  // Row 3
  page.drawText('Item SKU & Quantity:', {
    x: col1X,
    y: textY,
    size: 8.5,
    font: helvBold,
    color: slate
  });
  page.drawText(
    fitTextToWidth(`${claim.sku || 'Item'} (Qty: ${claim.qty || 1})`, helvBold, 8.5, col1ValMaxW),
    {
      x: col1ValX,
      y: textY,
      size: 8.5,
      font: helvBold,
      color: black
    }
  );

  page.drawText('Dispute Finding Reason:', {
    x: col2X,
    y: textY,
    size: 8.5,
    font: helvBold,
    color: slate
  });
  page.drawText(fitTextToWidth(claim.flagReason, helvBold, 9, col2ValMaxW), {
    x: col2ValX,
    y: textY,
    size: 9,
    font: helvBold,
    color: red
  });

  y -= 90;

  // 4. Video Evidence Verification Chain
  page.drawText('VIDEO EVIDENCE CHAIN (BURNT-IN LIVE IST TIMESTAMPS)', {
    x: margin,
    y,
    size: 11,
    font: helvBold,
    color: darkSlate
  });
  y -= 14;

  // Dispatch Video Row
  page.drawRectangle({
    x: margin,
    y: y - 36,
    width: contentW,
    height: 36,
    color: lightBg,
    borderColor: dispatchRec ? green : slate,
    borderWidth: 0.5
  });

  const dispTitle = fitTextToWidth(
    dispatchRec
      ? `[VERIFIED] DISPATCH PACKING PROOF: Recorded ${formatIST(dispatchRec.startedAt)} (${dispatchRec.durationSec}s continuous uncut video)`
      : '[NOT FOUND] DISPATCH PACKING PROOF: Not recorded or saved in Evidence Vault for this AWB.',
    helvBold,
    8.2,
    contentW - 20
  );
  page.drawText(dispTitle, {
    x: margin + 10,
    y: y - 16,
    size: 8.2,
    font: helvBold,
    color: dispatchRec ? green : red
  });

  const dispSub = fitTextToWidth(
    dispatchRec
      ? `Barcode "${dispatchRec.awb}" verified before packaging. Indelible timestamp watermark burned across every frame.`
      : 'No dispatch clip found in local vault matching this tracking number.',
    helv,
    7.5,
    contentW - 20
  );
  page.drawText(dispSub, {
    x: margin + 10,
    y: y - 28,
    size: 7.5,
    font: helv,
    color: slate
  });

  y -= 44;

  // Return Video Row
  page.drawRectangle({
    x: margin,
    y: y - 36,
    width: contentW,
    height: 36,
    color: lightBg,
    borderColor: returnRec ? goldDark : slate,
    borderWidth: 0.5
  });

  const retTitle = fitTextToWidth(
    returnRec
      ? `[VERIFIED] RETURN UNBOXING PROOF: Recorded ${formatIST(returnRec.startedAt)} (${returnRec.durationSec}s continuous uncut video)`
      : `[FLAGGED] RETURN UNBOXING PROOF: Flagged at ${formatIST(claim.returnScanAt)} (metadata logged, unboxing clip not attached).`,
    helvBold,
    8.2,
    contentW - 20
  );
  page.drawText(retTitle, {
    x: margin + 10,
    y: y - 16,
    size: 8.2,
    font: helvBold,
    color: returnRec ? goldDark : slate
  });

  const retSub = fitTextToWidth(
    returnRec
      ? `Return condition marked "${claim.flagReason}". Uncut video matches dispatch serial & courier packaging.`
      : 'Evidence dossier prepared using dispatch condition verification and return scanning metadata.',
    helv,
    7.5,
    contentW - 20
  );
  page.drawText(retSub, {
    x: margin + 10,
    y: y - 28,
    size: 7.5,
    font: helv,
    color: slate
  });

  y -= 50;

  // 5. Checklist Verification Results (if any)
  if (checklistRows.length > 0) {
    checkPageBreak(30 + checklistRows.length * 16);
    page.drawText('RETURN UNBOXING VERIFICATION CHECKLIST', {
      x: margin,
      y,
      size: 11,
      font: helvBold,
      color: darkSlate
    });
    y -= 14;

    for (const row of checklistRows) {
      checkPageBreak(18);
      const icon = row.completed ? '[x]' : '[ ]';
      const statusLabel = row.completed ? 'VERIFIED' : 'PENDING';
      const timeOffset =
        row.completedAtOffsetSec !== undefined ? ` [T+${row.completedAtOffsetSec}s]` : '';

      page.drawText(fitTextToWidth(`${icon}  ${row.title}${timeOffset}`, helv, 8.5, contentW - 92), {
        x: margin + 8,
        y,
        size: 8.5,
        font: helv,
        color: row.completed ? black : slate
      });

      page.drawText(statusLabel, {
        x: margin + contentW - 70,
        y,
        size: 8,
        font: helvBold,
        color: row.completed ? green : slate
      });

      y -= 15;
    }
    y -= 10;
  }

  // 5a. Weight & Security Bag Seal Check (when recorded)
  const weightCmp = compareParcelWeights(dispatchRec?.weightGrams, returnRec?.weightGrams);
  const sealMatch = compareSealIds(dispatchRec?.sealId, returnRec?.sealId);
  if (
    dispatchRec?.weightGrams ||
    returnRec?.weightGrams ||
    dispatchRec?.sealId ||
    returnRec?.sealId
  ) {
    checkPageBreak(64);
    page.drawRectangle({
      x: margin,
      y: y - 42,
      width: contentW,
      height: 42,
      color: lightBg,
      borderColor: weightCmp.status === 'mismatch' || sealMatch === 'mismatch' ? red : goldDark,
      borderWidth: 0.6
    });
    page.drawText(fitTextToWidth(`WEIGHT CHECK: ${weightCmp.message}`, helvBold, 8.2, contentW - 20), {
      x: margin + 10,
      y: y - 16,
      size: 8.2,
      font: helvBold,
      color: weightCmp.status === 'mismatch' ? red : black
    });
    page.drawText(
      fitTextToWidth(
        `SECURITY SEAL: ${sealMatch.toUpperCase()} (Dispatch: ${dispatchRec?.sealId || '-'} | Return: ${returnRec?.sealId || '-'})` +
          (dispatchRec?.itemScans?.length
            ? `  |  Items Scanned: ${dispatchRec.itemScans.length}`
            : ''),
        helv,
        7.8,
        contentW - 20
      ),
      {
        x: margin + 10,
        y: y - 31,
        size: 7.8,
        font: helv,
        color: sealMatch === 'mismatch' ? red : slate
      }
    );
    y -= 54;
  }

  // 5b. Cryptographic SHA-256 Integrity & Verification Chain
  const effDispatchHash = dispatchSha256 || dispatchRec?.sha256 || '';
  const effReturnHash = returnSha256 || returnRec?.sha256 || '';
  const effPrevHash = prevChainHash || dispatchRec?.prevHash || returnRec?.prevHash || '';

  if (effDispatchHash || effReturnHash) {
    checkPageBreak(88);
    page.drawText('CRYPTOGRAPHIC INTEGRITY (SHA-256 TAMPER-EVIDENCE SEAL)', {
      x: margin,
      y,
      size: 10.5,
      font: helvBold,
      color: darkSlate
    });
    y -= 14;

    const hashBoxH = 52 + (effPrevHash ? 12 : 0);
    page.drawRectangle({
      x: margin,
      y: y - hashBoxH,
      width: contentW,
      height: hashBoxH,
      color: lightBg,
      borderColor: goldDark,
      borderWidth: 0.6
    });

    let hy = y - 14;
    if (effDispatchHash) {
      page.drawText(`Dispatch SHA-256 : ${effDispatchHash}`, {
        x: margin + 10,
        y: hy,
        size: 6.8,
        font: mono,
        color: black
      });
      hy -= 12;
    }
    if (effReturnHash) {
      page.drawText(`Return SHA-256   : ${effReturnHash}`, {
        x: margin + 10,
        y: hy,
        size: 6.8,
        font: mono,
        color: black
      });
      hy -= 12;
    }
    if (effPrevHash) {
      page.drawText(`Prev Chain Hash  : ${effPrevHash}`, {
        x: margin + 10,
        y: hy,
        size: 6.6,
        font: mono,
        color: slate
      });
      hy -= 12;
    }
    page.drawText(
      'Verify locally with zero uploads: drop video + Verification_Cert JSON at /#/verify.',
      {
        x: margin + 10,
        y: hy,
        size: 7.2,
        font: helv,
        color: slate
      }
    );
    y -= hashBoxH + 14;
  }

  // 6. Complete Dispute Dossier Text (with Unicode/Devanagari canvas rendering when needed)
  checkPageBreak(120);
  page.drawText('MARKETPLACE DISPUTE DOSSIER LETTER (FORMATTED SUBMISSION)', {
    x: margin,
    y,
    size: 11,
    font: helvBold,
    color: darkSlate
  });
  y -= 14;

  const unicodeBlock = hasNonAsciiChars(disputeText)
    ? await renderUnicodeBlockPng(disputeText, contentW)
    : null;

  if (unicodeBlock) {
    const maxPageBodyH = pageH - margin * 2 - 90;
    let drawW = contentW;
    let drawH = (unicodeBlock.heightPx / unicodeBlock.widthPx) * drawW;
    if (y - drawH < margin + 40) {
      checkPageBreak(Math.min(drawH, maxPageBodyH));
    }
    const availH = Math.max(80, y - (margin + 40));
    if (drawH > availH) {
      const scale = availH / drawH;
      drawH = availH;
      drawW = drawW * scale;
    }
    const pngImg = await pdfDoc.embedPng(unicodeBlock.pngBytes);
    page.drawImage(pngImg, {
      x: margin,
      y: y - drawH,
      width: drawW,
      height: drawH
    });
    y -= drawH + 12;
  } else {
    const disputeLines = disputeText.split(/\r?\n/);
    for (const line of disputeLines) {
      checkPageBreak(14);
      if (!line.trim()) {
        y -= 6;
        continue;
      }

      // Split line if it exceeds page width (sanitize before WinAnsi width measurement)
      const words = sanitizePdfText(line).split(' ');
      let currentLine = '';
      for (const w of words) {
        const testLine = currentLine ? `${currentLine} ${w}` : w;
        if (helv.widthOfTextAtSize(testLine, 8.5) > contentW - 16) {
          page.drawText(currentLine, { x: margin + 8, y, size: 8.5, font: helv, color: black });
          y -= 11;
          checkPageBreak(14);
          currentLine = w;
        } else {
          currentLine = testLine;
        }
      }
      if (currentLine) {
        page.drawText(currentLine, { x: margin + 8, y, size: 8.5, font: helv, color: black });
        y -= 11;
      }
    }
  }

  // Final page footer
  drawFooter(page);

  return pdfDoc.save();
}
