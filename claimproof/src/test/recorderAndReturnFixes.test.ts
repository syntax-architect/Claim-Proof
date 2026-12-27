import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as schema from '../db/schema';
import { db } from '../db/schema';
import {
  resolveRecordingVideoFileName,
  returnVideoFileName,
  vaultSubPath,
  videoFileName
} from '../lib/vaultPaths';
import { loadRecordingMedia } from '../services/mediaLibrary';
import { checkRecordingFileState } from '../services/evidenceSearch';
import { findDispatchEvidence, NINETY_DAYS_MS } from '../services/claimEngine';
import { reencodeVideoToTargetSize } from '../services/videoProcessing';
import { formatParcelCallout } from '../lib/voiceCallouts';
import { FREE_AWBS_PER_DAY, checkRecordingQuota } from '../lib/quota';
import type { ClaimItem, RecordingMeta } from '../types';

function createMockVault(files: Record<string, Blob>): FileSystemDirectoryHandle {
  const makeDir = (prefix: string): FileSystemDirectoryHandle =>
    ({
      kind: 'directory',
      name: prefix || 'vault',
      getDirectoryHandle: async (segment: string) =>
        makeDir(prefix ? `${prefix}/${segment}` : segment),
      getFileHandle: async (name: string) => {
        const key = prefix ? `${prefix}/${name}` : name;
        const blob = files[key];
        if (!blob) {
          const err = new Error(`Not found: ${key}`);
          err.name = 'NotFoundError';
          throw err;
        }
        return {
          kind: 'file',
          name,
          getFile: async () => blob
        } as unknown as FileSystemFileHandle;
      }
    }) as unknown as FileSystemDirectoryHandle;

  return makeDir('');
}

describe('Return video resolution, 90-day lookback, compression, quota & voice callouts', () => {
  beforeEach(async () => {
    await db.recordings.clear();
    await db.media_cache.clear();
    await db.usage_counters.clear();
    await db.settings.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves canonical dispatch, return take 1, and return take N filenames', () => {
    expect(
      resolveRecordingVideoFileName({ awb: 'MSH123', type: 'dispatch', videoMime: 'video/mp4' })
    ).toBe(videoFileName('MSH123', 'video/mp4'));
    expect(
      resolveRecordingVideoFileName({ awb: 'MSH123', type: 'return', videoMime: 'video/mp4' })
    ).toBe(returnVideoFileName('MSH123', 'video/mp4', 1));
    expect(
      resolveRecordingVideoFileName({
        awb: 'MSH123',
        type: 'return',
        videoMime: 'video/webm',
        takeIndex: 2
      })
    ).toBe('MSH123_Return_Take2.webm');
  });

  it('replays return videos from disk vault after media_cache eviction (and falls back for legacy names)', async () => {
    const startedAt = Date.UTC(2026, 11, 20, 10, 0, 0);
    const subPath = vaultSubPath('return', startedAt, 'RET999');
    const take2Name = 'RET999_Return_Take2.mp4';
    const fakeBlob = new Blob(['return-video-bytes'], { type: 'video/mp4' });
    const mockVault = createMockVault({ [`${subPath}/${take2Name}`]: fakeBlob });

    vi.spyOn(schema, 'getSetting').mockResolvedValue(mockVault as never);

    const recId = await db.recordings.add({
      awb: 'RET999',
      orderId: 'ORD-RET-999',
      sku: 'SKU-1',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      type: 'return',
      startedAt,
      endedAt: startedAt + 10_000,
      durationSec: 10,
      videoMime: 'video/mp4',
      videoBytes: fakeBlob.size,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: subPath,
      takeIndex: 2,
      demo: false,
      flagged: false
    });

    // Not in media_cache (evicted) — must read from vault via resolveRecordingVideoFileName
    const media = await loadRecordingMedia(recId);
    expect(media?.videoUrl).toBeTruthy();
    const rec = (await db.recordings.get(recId)) as RecordingMeta;
    expect(await checkRecordingFileState(rec)).toBe('found');
    if (media?.videoUrl) URL.revokeObjectURL(media.videoUrl);

    // Legacy return clip saved under dispatch naming must also resolve via fallback
    const legacyStarted = Date.UTC(2026, 11, 21, 10, 0, 0);
    const legacySubPath = vaultSubPath('return', legacyStarted, 'LEG111');
    const legacyVault = createMockVault({
      [`${legacySubPath}/LEG111_Video.mp4`]: fakeBlob
    });
    vi.spyOn(schema, 'getSetting').mockResolvedValue(legacyVault as never);
    const legacyId = await db.recordings.add({
      awb: 'LEG111',
      orderId: 'ORD-LEG',
      sku: 'SKU-L',
      size: 'L',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Flipkart',
      type: 'return',
      startedAt: legacyStarted,
      endedAt: legacyStarted + 5_000,
      durationSec: 5,
      videoMime: 'video/mp4',
      videoBytes: fakeBlob.size,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: legacySubPath,
      demo: false,
      flagged: false
    });
    const legacyRec = (await db.recordings.get(legacyId)) as RecordingMeta;
    expect(await checkRecordingFileState(legacyRec)).toBe('found');
  });

  it('matches dispatch videos up to 90 days before return scan and excludes >90 days', async () => {
    expect(NINETY_DAYS_MS).toBe(90 * 24 * 3_600_000);
    const returnScanAt = Date.UTC(2026, 11, 26, 12, 0, 0);
    const thirtyFiveDaysAgo = returnScanAt - 35 * 24 * 3_600_000;
    const hundredDaysAgo = returnScanAt - 100 * 24 * 3_600_000;

    await db.recordings.add({
      awb: 'MATCH35',
      orderId: 'ORD-35',
      sku: 'SKU-35',
      size: 'M',
      qty: 1,
      courier: 'Ekart',
      marketplace: 'Flipkart',
      type: 'dispatch',
      startedAt: thirtyFiveDaysAgo,
      endedAt: thirtyFiveDaysAgo + 20_000,
      durationSec: 20,
      videoMime: 'video/mp4',
      videoBytes: 1000,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-11-21/Dispatch/MATCH35',
      demo: false,
      flagged: false
    });

    await db.recordings.add({
      awb: 'OLD100',
      orderId: 'ORD-100',
      sku: 'SKU-100',
      size: 'L',
      qty: 1,
      courier: 'Ekart',
      marketplace: 'Flipkart',
      type: 'dispatch',
      startedAt: hundredDaysAgo,
      endedAt: hundredDaysAgo + 20_000,
      durationSec: 20,
      videoMime: 'video/mp4',
      videoBytes: 1000,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-09-17/Dispatch/OLD100',
      demo: false,
      flagged: false
    });

    const baseClaim: ClaimItem = {
      awb: 'MATCH35',
      orderId: 'ORD-35',
      marketplace: 'Flipkart',
      courier: 'Ekart',
      sku: 'SKU-35',
      qty: 1,
      flagReason: 'Damaged',
      notes: '',
      returnScanAt,
      deadlineAt: returnScanAt + 336 * 3_600_000,
      status: 'pending',
      disputeText: ''
    };

    const matched = await findDispatchEvidence(baseClaim);
    expect(matched?.awb).toBe('MATCH35');

    const tooOld = await findDispatchEvidence({ ...baseClaim, awb: 'OLD100', orderId: 'ORD-100' });
    expect(tooOld).toBeUndefined();
  });

  it('does not skip re-encoding when blurLabelAddress is true, and preserves original blob on 4-min video >25 MB', async () => {
    const smallBlob = new Blob([new Uint8Array(1024)], { type: 'video/webm' });
    const blurred = await reencodeVideoToTargetSize(smallBlob, 25 * 1024 * 1024, 30, {
      blurLabelAddress: true
    });
    expect(blurred.reencoded).toBe(true);

    // 4-minute (240s) recording exceeding 25 MB (36 MB) -> bitrate ~873 kbps >= 350 kbps floor
    const bigSize = 36 * 1024 * 1024;
    const fakeBigBlob = { size: bigSize, type: 'video/webm' } as Blob;
    const targetBytes = 25 * 1024 * 1024;
    const res = await reencodeVideoToTargetSize(fakeBigBlob, targetBytes, 240);
    expect(res.reencoded).toBe(true);
    expect(res.fileSizeBytes).toBeLessThanOrEqual(targetBytes);
    // Original file size must never be mutated (Rule 11)
    expect(fakeBigBlob.size).toBe(bigSize);
  });

  it('announces unmatched parcels in EN and HI without misleading "1 unit"', () => {
    expect(formatParcelCallout({ qty: 1, matched: false }, 'en')).toBe(
      'Unmatched parcel, recording started'
    );
    expect(formatParcelCallout({ qty: 1, matched: false }, 'hi')).toBe(
      'अनमैच्ड पार्सल, रिकॉर्डिंग शुरू'
    );
    expect(formatParcelCallout({ qty: 3, sku: 'KURTA-XL', matched: true }, 'en')).toContain(
      'Multi quantity, 3 units'
    );
    expect(formatParcelCallout({ qty: 2, sku: 'SAREE-RED', matched: true }, 'hi')).toContain(
      'ध्यान दें, 2 पीस'
    );
  });

  it('checkRecordingQuota does not consume quota and Free tier limit is 5 videos/day', async () => {
    expect(FREE_AWBS_PER_DAY).toBe(5);
    const firstCheck = await checkRecordingQuota();
    expect(firstCheck.allowed).toBe(true);
    expect(firstCheck.used).toBe(0);
    expect(firstCheck.limit).toBe(5);

    const secondCheck = await checkRecordingQuota();
    expect(secondCheck.used).toBe(0);
  });
});
