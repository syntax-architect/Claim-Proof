/* SABOOT Suite — Guided 6-Angle Return/Dispatch Photo Proof Stitcher.
 * Captures Front, Back, Left, Right, Top, and Bottom stills and stitches them
 * into a single labeled 1440×960 (3×2) PNG Evidence Proof Sheet (zero cloud).
 */

import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { assertPlanFeature } from './licenseService';

export type AngleSlotId = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface AngleSlotDef {
  id: AngleSlotId;
  order: number;
  label: string;
}

export const SIX_ANGLE_SLOTS: readonly AngleSlotDef[] = [
  { id: 'front', order: 1, label: 'FRONT (AWB)' },
  { id: 'back', order: 2, label: 'BACK' },
  { id: 'left', order: 3, label: 'LEFT SIDE' },
  { id: 'right', order: 4, label: 'RIGHT SIDE' },
  { id: 'top', order: 5, label: 'TOP / SEAL' },
  { id: 'bottom', order: 6, label: 'BOTTOM' }
];

async function blobToDrawable(blob: Blob): Promise<ImageBitmap | HTMLImageElement | null> {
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

/**
 * Stitches up to 6 angle photo blobs into a labeled 3×2 PNG sheet (1440×960).
 * Returns null in non-browser test environments lacking 2D canvas.
 */
export async function stitchSixAngleSheet(
  awb: string,
  photos: Partial<Record<AngleSlotId, Blob>>,
  capturedAt: number = Date.now()
): Promise<Blob | null> {
  await assertPlanFeature('sixAngleCapture');
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0B0C0E';
  ctx.fillRect(0, 0, 1440, 960);

  // Header
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, 1440, 64);
  ctx.fillStyle = '#C9A45C';
  ctx.fillRect(0, 62, 1440, 2);
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`${BRAND.name.toUpperCase()} · 6-ANGLE PARCEL PROOF SHEET`, 24, 28);
  ctx.fillStyle = '#F2EFE8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`AWB: ${awb || 'UNSPECIFIED'}   |   ${formatIST(capturedAt)}`, 24, 50);

  const cols = 3;
  const pad = 20;
  const cellW = Math.floor((1440 - pad * (cols + 1)) / cols);
  const cellH = 408;
  const startY = 84;

  for (let i = 0; i < SIX_ANGLE_SLOTS.length; i++) {
    const slot = SIX_ANGLE_SLOTS[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cellW + pad);
    const y = startY + row * (cellH + pad);

    ctx.fillStyle = '#181A1F';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.strokeStyle = '#22252B';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cellW, cellH);

    const blob = photos[slot.id];
    if (blob) {
      const img = await blobToDrawable(blob);
      if (img) {
        const iw = 'width' in img ? img.width : 1;
        const ih = 'height' in img ? img.height : 1;
        const scale = Math.max(cellW / Math.max(1, iw), cellH / Math.max(1, ih));
        const dw = iw * scale;
        const dh = ih * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cellW, cellH);
        ctx.clip();
        ctx.drawImage(img, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#8F8B82';
      ctx.font = '14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NOT CAPTURED', x + cellW / 2, y + cellH / 2);
      ctx.textAlign = 'left';
    }

    // Corner label
    ctx.fillStyle = '#0B0C0E';
    ctx.fillRect(x + 8, y + 8, 148, 24);
    ctx.fillStyle = '#C9A45C';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`${slot.order}. ${slot.label}`, x + 16, y + 24);
  }

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
