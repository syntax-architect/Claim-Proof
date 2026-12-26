import { describe, expect, it } from 'vitest';
import {
  GENESIS_HASH,
  isValidSha256Hex,
  parseVerificationCertificate,
  sealRecordingIntegrity,
  verifyVideoIntegrity
} from '../services/integrityService';

describe('integrityService (SHA-256 hash chain & verification)', () => {
  it('validates 64-char hex SHA-256 strings', () => {
    expect(isValidSha256Hex('a'.repeat(64))).toBe(true);
    expect(isValidSha256Hex('A'.repeat(64))).toBe(true);
    expect(isValidSha256Hex('z'.repeat(64))).toBe(false);
    expect(isValidSha256Hex('abc123')).toBe(false);
  });

  it('seals a video blob and verifies exact match locally', async () => {
    const blob = new Blob(['saboot-test-video-bytes-001'], { type: 'video/mp4' });
    const sealed = await sealRecordingIntegrity(
      blob,
      {
        awb: 'TESTAWB001',
        orderId: 'ORD-100',
        sku: 'SKU-RED-L',
        type: 'dispatch',
        startedAt: 1735190000000,
        durationSec: 12,
        videoMime: 'video/mp4',
        dualCamera: true
      },
      GENESIS_HASH
    );

    expect(isValidSha256Hex(sealed.sha256)).toBe(true);
    expect(sealed.prevHash).toBe(GENESIS_HASH);
    expect(sealed.certificate.dualCamera).toBe(true);
    expect(sealed.certificate.recordedAtIST).toContain('IST');

    const verifyOk = await verifyVideoIntegrity(blob, {
      sha256: sealed.sha256,
      videoBytes: blob.size
    });
    expect(verifyOk.valid).toBe(true);
    expect(verifyOk.status).toBe('verified');
    expect(verifyOk.mismatches).toHaveLength(0);
  });

  it('detects tampered video bytes and wrong sizes', async () => {
    const original = new Blob(['original-uncut-footage'], { type: 'video/mp4' });
    const tampered = new Blob(['edited---uncut-footage'], { type: 'video/mp4' });

    const sealed = await sealRecordingIntegrity(
      original,
      {
        awb: 'TESTAWB002',
        orderId: 'ORD-200',
        sku: 'SKU-BLK-M',
        type: 'return',
        startedAt: 1735190000000,
        durationSec: 8,
        videoMime: 'video/mp4'
      },
      'b'.repeat(64)
    );

    const res = await verifyVideoIntegrity(tampered, {
      sha256: sealed.sha256,
      videoBytes: original.size
    });
    expect(res.valid).toBe(false);
    expect(res.status).toBe('tampered');
    expect(res.mismatches.length).toBeGreaterThan(0);
  });

  it('parses valid certificate JSON and rejects invalid JSON', () => {
    const valid = parseVerificationCertificate(
      JSON.stringify({
        schemaVersion: 1,
        awb: 'AWB999',
        sha256: 'c'.repeat(64),
        prevHash: GENESIS_HASH,
        type: 'dispatch',
        videoBytes: 42
      })
    );
    expect(valid?.awb).toBe('AWB999');
    expect(parseVerificationCertificate('not-json')).toBeNull();
    expect(parseVerificationCertificate(JSON.stringify({ awb: 'AWB999', sha256: 'bad' }))).toBeNull();
  });
});
