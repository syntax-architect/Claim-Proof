/* SABOOT Suite — Privacy-Clean Deterrent "Order Packed" Card PNG Generator.
 * Produces a 1080×720 shareable proof card containing ZERO buyer PII (no name,
 * phone, or street address) so sellers can notify high-value COD/D2C buyers
 * that their parcel was packed under uncut video before delivery.
 */

import { BRAND } from '../config/brand';
import { formatIST } from '../lib/dateUtils';
import { assertPlanFeature } from './licenseService';
import type { RecordingMeta } from '../types';

export interface OrderPackedCardInput {
  recording: RecordingMeta;
  thumbnailBlob?: Blob | null;
}

export async function generateOrderPackedCardPng(
  input: OrderPackedCardInput
): Promise<Blob | null> {
  await assertPlanFeature('orderPackedCard');
  if (typeof document === 'undefined') return null;
  const { recording, thumbnailBlob } = input;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0B0C0E';
  ctx.fillRect(0, 0, 1080, 720);

  // Header
  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, 1080, 88);
  ctx.fillStyle = '#C9A45C';
  ctx.fillRect(0, 86, 1080, 2);
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`${BRAND.name.toUpperCase()} · ORDER PACKED PROOF`, 36, 40);
  ctx.fillStyle = '#6CC29A';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('VERIFIED UNCUT PACKING VIDEO ARCHIVED', 36, 68);

  // Optional Thumbnail
  let drewThumb = false;
  if (thumbnailBlob && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(thumbnailBlob);
      const tx = 36;
      const ty = 118;
      const tw = 520;
      const th = 440;
      const scale = Math.max(tw / bmp.width, th / bmp.height);
      const dw = bmp.width * scale;
      const dh = bmp.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(tx, ty, tw, th);
      ctx.clip();
      ctx.drawImage(bmp, tx + (tw - dw) / 2, ty + (th - dh) / 2, dw, dh);
      ctx.restore();
      ctx.strokeStyle = '#C9A45C';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx, ty, tw, th);
      drewThumb = true;
    } catch {
      /* fallback card */
    }
  }

  const infoX = drewThumb ? 588 : 36;
  const infoW = drewThumb ? 456 : 1008;
  ctx.fillStyle = '#181A1F';
  ctx.fillRect(infoX, 118, infoW, 440);
  ctx.strokeStyle = '#22252B';
  ctx.lineWidth = 2;
  ctx.strokeRect(infoX, 118, infoW, 440);

  const lines: [string, string][] = [
    ['ORDER ID', recording.orderId || '—'],
    ['AWB / TRACKING', recording.awb || '—'],
    ['SKU', recording.sku || '—'],
    ['QUANTITY', String(recording.qty || 1)],
    ['COURIER', recording.courier || '—'],
    ['WEIGHT', recording.weightGrams ? `${recording.weightGrams} g` : '—'],
    ['SECURITY SEAL', recording.sealId || '—'],
    ['PACKED AT', formatIST(recording.startedAt)],
    ['SHA-256 SEAL', recording.sha256 ? `${recording.sha256.slice(0, 18)}…` : 'LOCAL ARCHIVED']
  ];

  let ly = 158;
  for (const [k, v] of lines) {
    ctx.fillStyle = '#8F8B82';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(k, infoX + 24, ly);
    ctx.fillStyle = '#F2EFE8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(v.slice(0, 32), infoX + 24, ly + 22);
    ly += 44;
  }

  // Privacy footer
  ctx.fillStyle = '#121316';
  ctx.fillRect(36, 594, 1008, 86);
  ctx.fillStyle = '#A9A59B';
  ctx.font = '14px sans-serif';
  ctx.fillText(
    'Privacy-safe summary: buyer name, phone number, and street address are intentionally omitted.',
    60,
    632
  );
  ctx.fillStyle = '#C9A45C';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`Archived locally via ${BRAND.domain} — Thank you for shopping with us.`, 60, 660);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
