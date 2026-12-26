/* SABOOT Suite — Side-by-Side Dispatch vs Return Comparison Exporter.
 * Builds a single 1280×720 side-by-side comparison image (PNG) pairing outbound
 * dispatch and inbound return evidence with IST timestamps, weights delta, and
 * security bag seal match status — ideal for portals that accept limited files.
 * Strictly client-side, zero cloud uploads, Obsidian & Champagne palette.
 */

import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { assertPlanFeature } from './licenseService';
import { compareParcelWeights } from './weighingScale';
import { compareSealIds } from './packingVerification';
import type { RecordingMeta } from '../types';

export interface SideBySideComparisonInput {
  awb: string;
  orderId?: string;
  marketplace?: string;
  dispatchRec?: RecordingMeta | null;
  returnRec?: RecordingMeta | null;
  dispatchFrame?: Blob | null;
  returnFrame?: Blob | null;
  dispatchSealId?: string;
  returnSealId?: string;
}

async function blobToImageBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      /* fallback below */
    }
  }
  if (typeof Image === 'undefined' || typeof URL === 'undefined') return null;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function drawPlaceholderPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  sub: string
): void {
  ctx.fillStyle = '#181A1F';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#22252B';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#A9A59B';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 - 8);
  ctx.fillStyle = '#8F8B82';
  ctx.font = '13px monospace';
  ctx.fillText(sub, x + w / 2, y + h / 2 + 18);
  ctx.textAlign = 'left';
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: ImageBitmap | HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const iw = 'width' in img ? img.width : 1;
  const ih = 'height' in img ? img.height : 1;
  const scale = Math.max(w / Math.max(1, iw), h / Math.max(1, ih));
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * Generates a 1280×720 side-by-side Dispatch vs Return comparison PNG Blob.
 * Returns null if HTML 2D canvas is unavailable (e.g., Node/jsdom tests).
 */
export async function generateSideBySideComparisonPng(
  input: SideBySideComparisonInput
): Promise<Blob | null> {
  await assertPlanFeature('sideBySideComparison');
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background
  ctx.fillStyle = '#0B0C0E';
  ctx.fillRect(0, 0, 1280, 720);

  // Header bar
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, 1280, 72);
  ctx.fillStyle = '#C9A45C';
  ctx.fillRect(0, 70, 1280, 2);

  ctx.fillStyle = '#C9A45C';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`${BRAND.name.toUpperCase()} · SIDE-BY-SIDE PROOF COMPARISON`, 28, 32);

  ctx.fillStyle = '#F2EFE8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(
    `AWB: ${input.awb}${input.orderId ? `  |  ORDER: ${input.orderId}` : ''}${input.marketplace ? `  |  ${input.marketplace}` : ''}`,
    28,
    55
  );

  // Two evidence panels
  const panelW = 604;
  const panelH = 490;
  const panelY = 96;
  const leftX = 28;
  const rightX = 648;

  // Panel headers
  ctx.fillStyle = '#6CC29A';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(
    `DISPATCH · ${input.dispatchRec ? formatIST(input.dispatchRec.startedAt) : 'NOT ATTACHED'}`,
    leftX,
    panelY - 8
  );

  ctx.fillStyle = '#E39A4F';
  ctx.fillText(
    `RETURN · ${input.returnRec ? formatIST(input.returnRec.startedAt) : 'NOT ATTACHED'}`,
    rightX,
    panelY - 8
  );

  const dispImg = input.dispatchFrame ? await blobToImageBitmap(input.dispatchFrame) : null;
  if (dispImg) {
    drawCoverImage(ctx, dispImg, leftX, panelY, panelW, panelH);
  } else {
    drawPlaceholderPanel(
      ctx,
      leftX,
      panelY,
      panelW,
      panelH,
      'DISPATCH EVIDENCE',
      input.dispatchRec ? `${input.dispatchRec.durationSec}s clip recorded` : 'No dispatch frame'
    );
  }

  const retImg = input.returnFrame ? await blobToImageBitmap(input.returnFrame) : null;
  if (retImg) {
    drawCoverImage(ctx, retImg, rightX, panelY, panelW, panelH);
  } else {
    drawPlaceholderPanel(
      ctx,
      rightX,
      panelY,
      panelW,
      panelH,
      'RETURN UNBOXING',
      input.returnRec ? `${input.returnRec.durationSec}s clip recorded` : 'No return frame'
    );
  }

  // Footer audit strip (weights, seal match, SHA-256 prefixes)
  const footY = 608;
  ctx.fillStyle = '#121316';
  ctx.fillRect(28, footY, 1224, 88);
  ctx.strokeStyle = '#22252B';
  ctx.lineWidth = 1;
  ctx.strokeRect(28, footY, 1224, 88);

  const weightCmp = compareParcelWeights(
    input.dispatchRec?.weightGrams ?? null,
    input.returnRec?.weightGrams ?? null
  );
  const sealStatus = compareSealIds(
    input.dispatchSealId ?? input.dispatchRec?.sealId,
    input.returnSealId ?? input.returnRec?.sealId
  );

  ctx.font = 'bold 14px monospace';
  ctx.fillStyle =
    weightCmp.status === 'mismatch'
      ? '#E88A82'
      : weightCmp.status === 'match'
        ? '#6CC29A'
        : '#A9A59B';
  ctx.fillText(`WEIGHT: ${weightCmp.message}`, 48, footY + 30);

  ctx.fillStyle =
    sealStatus === 'mismatch' ? '#E88A82' : sealStatus === 'match' ? '#6CC29A' : '#A9A59B';
  ctx.fillText(
    `SEAL ID: ${sealStatus.toUpperCase()} (Dispatch: ${input.dispatchSealId ?? input.dispatchRec?.sealId ?? '—'} | Return: ${input.returnSealId ?? input.returnRec?.sealId ?? '—'})`,
    48,
    footY + 54
  );

  ctx.fillStyle = '#8F8B82';
  ctx.font = '11px monospace';
  const dHash = input.dispatchRec?.sha256 ? input.dispatchRec.sha256.slice(0, 16) + '…' : '—';
  const rHash = input.returnRec?.sha256 ? input.returnRec.sha256.slice(0, 16) + '…' : '—';
  ctx.fillText(
    `SHA-256 Dispatch: ${dHash}   |   Return: ${rHash}   |   Generated ${formatIST(Date.now())}`,
    48,
    footY + 76
  );

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
