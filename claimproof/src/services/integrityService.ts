/* SABOOT Suite — Cryptographic Evidence Integrity Service (Zero-Dependency).
 * Computes SHA-256 tamper-evidence hashes for every local recording, links each
 * clip to the previous clip via a local hash chain, exports portable
 * verification.json certificates, and verifies any video against its certificate
 * or expected hash 100% locally in the browser (zero cloud uploads).
 */

import { BRAND } from '../config/brand';
import { db } from '../db/schema';
import { formatIST } from '../lib/dateUtils';
import { computeSha256 } from './dataChannelTransfer';
import type { RecordingType } from '../types';

export const GENESIS_HASH = 'GENESIS';

export interface SabootVerificationCertificate {
  schemaVersion: 1;
  app: string;
  awb: string;
  orderId: string;
  sku: string;
  type: RecordingType;
  sha256: string;
  prevHash: string;
  recordedAt: number;
  recordedAtIST: string;
  chainedAt: number;
  chainedAtIST: string;
  durationSec: number;
  videoBytes: number;
  videoMime: string;
  dualCamera: boolean;
  note: string;
}

export interface IntegritySealResult {
  sha256: string;
  prevHash: string;
  hashChainedAt: number;
  certificate: SabootVerificationCertificate;
}

export type VerifyStatus = 'verified' | 'tampered' | 'size_mismatch' | 'invalid_input';

export interface VerifyProofResult {
  valid: boolean;
  status: VerifyStatus;
  computedHash: string;
  expectedHash: string;
  fileBytes: number;
  expectedBytes?: number;
  mismatches: string[];
  checkedAtIST: string;
}

export function isValidSha256Hex(value: string): boolean {
  return /^[a-f0-9]{64}$/i.test(value.trim());
}

/**
 * Returns the most recent non-empty SHA-256 hash stored in IndexedDB recordings,
 * forming a tamper-evident local chain. Returns 'GENESIS' if no prior hash exists.
 */
export async function getLatestChainHash(): Promise<string> {
  try {
    const recent = await db.recordings.orderBy('startedAt').reverse().limit(25).toArray();
    for (const rec of recent) {
      if (rec.sha256 && isValidSha256Hex(rec.sha256)) {
        return rec.sha256.toLowerCase();
      }
    }
  } catch {
    /* IndexedDB unavailable in restricted environments — fall back cleanly */
  }
  return GENESIS_HASH;
}

/**
 * Computes SHA-256 for a recording blob and seals it into the local hash chain.
 */
export async function sealRecordingIntegrity(
  videoBlob: Blob,
  meta: {
    awb: string;
    orderId: string;
    sku: string;
    type: RecordingType;
    startedAt: number;
    durationSec: number;
    videoMime: string;
    dualCamera?: boolean;
  },
  overridePrevHash?: string
): Promise<IntegritySealResult> {
  const sha256 = (await computeSha256(videoBlob)).toLowerCase();
  const prevHash = overridePrevHash ?? (await getLatestChainHash());
  const hashChainedAt = Date.now();

  const certificate: SabootVerificationCertificate = {
    schemaVersion: 1,
    app: BRAND.name,
    awb: meta.awb,
    orderId: meta.orderId,
    sku: meta.sku,
    type: meta.type,
    sha256,
    prevHash,
    recordedAt: meta.startedAt,
    recordedAtIST: formatIST(meta.startedAt),
    chainedAt: hashChainedAt,
    chainedAtIST: formatIST(hashChainedAt),
    durationSec: meta.durationSec,
    videoBytes: videoBlob.size,
    videoMime: meta.videoMime || videoBlob.type || 'video/mp4',
    dualCamera: Boolean(meta.dualCamera),
    note: 'Tamper-evident local SHA-256 seal. Verify locally anytime with zero uploads at /#/verify.'
  };

  return { sha256, prevHash, hashChainedAt, certificate };
}

/**
 * Parses and validates a verification certificate JSON string.
 */
export function parseVerificationCertificate(rawJson: string): SabootVerificationCertificate | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<SabootVerificationCertificate>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.sha256 !== 'string' || !isValidSha256Hex(parsed.sha256)) return null;
    if (typeof parsed.awb !== 'string' || parsed.awb.trim().length === 0) return null;
    return {
      schemaVersion: 1,
      app: typeof parsed.app === 'string' ? parsed.app : BRAND.name,
      awb: parsed.awb,
      orderId: typeof parsed.orderId === 'string' ? parsed.orderId : '',
      sku: typeof parsed.sku === 'string' ? parsed.sku : '',
      type: parsed.type === 'return' ? 'return' : 'dispatch',
      sha256: parsed.sha256.toLowerCase(),
      prevHash: typeof parsed.prevHash === 'string' ? parsed.prevHash : GENESIS_HASH,
      recordedAt: typeof parsed.recordedAt === 'number' ? parsed.recordedAt : 0,
      recordedAtIST: typeof parsed.recordedAtIST === 'string' ? parsed.recordedAtIST : '',
      chainedAt: typeof parsed.chainedAt === 'number' ? parsed.chainedAt : 0,
      chainedAtIST: typeof parsed.chainedAtIST === 'string' ? parsed.chainedAtIST : '',
      durationSec: typeof parsed.durationSec === 'number' ? parsed.durationSec : 0,
      videoBytes: typeof parsed.videoBytes === 'number' ? parsed.videoBytes : 0,
      videoMime: typeof parsed.videoMime === 'string' ? parsed.videoMime : 'video/mp4',
      dualCamera: Boolean(parsed.dualCamera),
      note: typeof parsed.note === 'string' ? parsed.note : ''
    };
  } catch {
    return null;
  }
}

/**
 * Verifies a video file locally against a certificate or raw 64-character SHA-256 hash.
 */
export async function verifyVideoIntegrity(
  videoBlob: Blob,
  expected: { sha256: string; videoBytes?: number }
): Promise<VerifyProofResult> {
  const checkedAtIST = formatIST(Date.now());
  const normalizedExpected = expected.sha256.trim().toLowerCase();

  if (!isValidSha256Hex(normalizedExpected)) {
    return {
      valid: false,
      status: 'invalid_input',
      computedHash: '',
      expectedHash: normalizedExpected,
      fileBytes: videoBlob.size,
      expectedBytes: expected.videoBytes,
      mismatches: ['Expected SHA-256 hash must be exactly 64 hexadecimal characters.'],
      checkedAtIST
    };
  }

  const computedHash = (await computeSha256(videoBlob)).toLowerCase();
  const mismatches: string[] = [];

  if (expected.videoBytes && expected.videoBytes > 0 && videoBlob.size !== expected.videoBytes) {
    mismatches.push(
      `File size differs (file: ${videoBlob.size} bytes, certificate: ${expected.videoBytes} bytes).`
    );
  }

  if (computedHash !== normalizedExpected) {
    mismatches.push(
      'SHA-256 fingerprint does not match. This file was modified, re-encoded, or is a different video.'
    );
    return {
      valid: false,
      status: 'tampered',
      computedHash,
      expectedHash: normalizedExpected,
      fileBytes: videoBlob.size,
      expectedBytes: expected.videoBytes,
      mismatches,
      checkedAtIST
    };
  }

  if (mismatches.length > 0) {
    return {
      valid: false,
      status: 'size_mismatch',
      computedHash,
      expectedHash: normalizedExpected,
      fileBytes: videoBlob.size,
      expectedBytes: expected.videoBytes,
      mismatches,
      checkedAtIST
    };
  }

  return {
    valid: true,
    status: 'verified',
    computedHash,
    expectedHash: normalizedExpected,
    fileBytes: videoBlob.size,
    expectedBytes: expected.videoBytes,
    mismatches: [],
    checkedAtIST
  };
}
