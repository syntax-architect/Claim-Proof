/* Canonical vault path helpers. Both the recorder (writer) and the evidence
 * modals (reader) must agree on these — never hand-build vault paths. */

import type { RecordingType } from '../types';
import { istDateKey } from './dateUtils';

const WINDOWS_RESERVED_NAMES = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

export function sanitizeAwb(awb: string): string {
  const clean = awb.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  if (!clean) return 'UNKNOWN_AWB';
  return WINDOWS_RESERVED_NAMES.test(clean) ? `AWB_${clean}` : clean;
}

/** `<YYYY-MM-DD>/<Dispatch|Return>/<AWB>` relative to the vault root. */
export function vaultSubPath(type: RecordingType, startedAt: number, awb: string): string {
  return `${istDateKey(new Date(startedAt))}/${vaultTypeFolder(type)}/${sanitizeAwb(awb)}`;
}

export function vaultTypeFolder(type: RecordingType): 'Dispatch' | 'Return' {
  return type === 'return' ? 'Return' : 'Dispatch';
}

export function videoExtForMime(mime: string): 'mp4' | 'webm' {
  return mime.includes('mp4') ? 'mp4' : 'webm';
}

export function videoFileName(awb: string, mime: string): string {
  return `${sanitizeAwb(awb)}_Video.${videoExtForMime(mime)}`;
}

export function returnVideoFileName(awb: string, mime: string, takeIndex = 1): string {
  const ext = videoExtForMime(mime);
  return takeIndex > 1
    ? `${sanitizeAwb(awb)}_Return_Take${takeIndex}.${ext}`
    : `${sanitizeAwb(awb)}_Return_Video.${ext}`;
}

/**
 * Resolves the canonical on-disk video filename for any recording metadata row.
 * Returns `{AWB}_Return_Video.{ext}` (or `_Return_Take{N}.{ext}`) for returns
 * and `{AWB}_Video.{ext}` for dispatches.
 */
export function resolveRecordingVideoFileName(rec: {
  awb: string;
  type: RecordingType;
  videoMime: string;
  takeIndex?: number;
}): string {
  return rec.type === 'return'
    ? returnVideoFileName(rec.awb, rec.videoMime, rec.takeIndex ?? 1)
    : videoFileName(rec.awb, rec.videoMime);
}

export function photoCollageFileName(awb: string): string {
  return `${sanitizeAwb(awb)}_Photo_Collage.jpg`;
}
