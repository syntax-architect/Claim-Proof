/* SABOOT Suite — Local Operator Profiles, Salted PIN Auth & Shift KPI Service.
 * Zero-cloud accountability for multi-packer warehouses:
 * - Stores operator profiles strictly inside local IndexedDB (`operators` table)
 * - Hashes 4–6 digit PINs using salted SHA-256 (never stores plaintext PINs)
 * - Computes real per-operator packing KPIs & supervisor review queues
 */

import { db } from '../db/schema';
import { computeSha256 } from './dataChannelTransfer';
import type { ClaimItem, OperatorProfile, RecordingMeta, SupervisorReviewStatus } from '../types';

export interface OperatorKpiRow {
  operatorKey: string;
  operatorName: string;
  totalParcels: number;
  dispatchCount: number;
  returnCount: number;
  avgDurationSec: number;
  flaggedCount: number;
  claimsCount: number;
  claimRatePct: number;
  supervisorPending: number;
  supervisorFlagged: number;
}

export function generateSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashOperatorPin(pin: string, salt: string): Promise<string> {
  const payload = new TextEncoder().encode(`${salt}:${pin.trim()}`);
  return computeSha256(payload);
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyOperatorPin(profile: OperatorProfile, pin: string): Promise<boolean> {
  const candidate = await hashOperatorPin(pin, profile.pinSalt);
  return timingSafeEqualHex(candidate.toLowerCase(), profile.pinHash.toLowerCase());
}

export async function createOperatorProfile(input: {
  name: string;
  role: 'operator' | 'supervisor';
  pin: string;
}): Promise<number> {
  const cleanName = input.name.trim();
  const cleanPin = input.pin.trim();
  if (cleanName.length < 2) {
    throw new Error('Operator name must be at least 2 characters.');
  }
  if (!/^\d{4,6}$/.test(cleanPin)) {
    throw new Error('Operator PIN must be 4 to 6 digits.');
  }
  const pinSalt = generateSalt();
  const pinHash = await hashOperatorPin(cleanPin, pinSalt);
  return db.operators.add({
    name: cleanName,
    role: input.role,
    pinSalt,
    pinHash,
    active: true,
    createdAt: Date.now()
  });
}

export async function updateSupervisorReview(
  recordingId: number,
  status: SupervisorReviewStatus,
  note = ''
): Promise<void> {
  await db.recordings.update(recordingId, {
    supervisorStatus: status,
    supervisorNote: note.trim()
  });
}

/**
 * Computes per-operator shift KPIs from local recordings and claims.
 */
export function computeOperatorKpis(
  recordings: RecordingMeta[],
  claims: ClaimItem[] = []
): OperatorKpiRow[] {
  const safeRecordings = Array.isArray(recordings) ? recordings : [];
  const safeClaims = Array.isArray(claims) ? claims : [];
  const claimAwbs = new Set(
    safeClaims.map((c) => String(c?.awb ?? '').toUpperCase()).filter(Boolean)
  );
  const buckets = new Map<
    string,
    {
      name: string;
      total: number;
      dispatch: number;
      ret: number;
      durSum: number;
      flagged: number;
      claims: number;
      supPending: number;
      supFlagged: number;
    }
  >();

  for (const rec of safeRecordings) {
    if (!rec) continue;
    const key = rec.operatorId !== undefined ? `id:${rec.operatorId}` : 'unassigned';
    const name = rec.operatorName?.trim() || 'Unassigned';
    const b = buckets.get(key) ?? {
      name,
      total: 0,
      dispatch: 0,
      ret: 0,
      durSum: 0,
      flagged: 0,
      claims: 0,
      supPending: 0,
      supFlagged: 0
    };
    b.total += 1;
    if (rec.type === 'dispatch') b.dispatch += 1;
    else b.ret += 1;
    b.durSum += Number(rec.durationSec) || 0;
    if (rec.flagged) b.flagged += 1;
    if (rec.type === 'dispatch' && claimAwbs.has(String(rec.awb ?? '').toUpperCase())) {
      b.claims += 1;
    }
    if (!rec.supervisorStatus || rec.supervisorStatus === 'pending') b.supPending += 1;
    if (rec.supervisorStatus === 'flagged') b.supFlagged += 1;
    buckets.set(key, b);
  }

  return Array.from(buckets.entries())
    .map(([operatorKey, b]) => ({
      operatorKey,
      operatorName: b.name,
      totalParcels: b.total,
      dispatchCount: b.dispatch,
      returnCount: b.ret,
      avgDurationSec: b.total > 0 ? Math.round(b.durSum / b.total) : 0,
      flaggedCount: b.flagged,
      claimsCount: b.claims,
      claimRatePct: b.dispatch > 0 ? Math.round((b.claims / b.dispatch) * 100) : 0,
      supervisorPending: b.supPending,
      supervisorFlagged: b.supFlagged
    }))
    .sort((a, b) => b.totalParcels - a.totalParcels);
}
