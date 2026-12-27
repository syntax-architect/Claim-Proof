import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../db/schema';
import * as videoProcessing from '../services/videoProcessing';
import { createClaimKit, getUniqueKitDirectoryHandle } from '../services/claimKitBuilder';

describe('ClaimKitBuilder Service', () => {
  beforeEach(async () => {
    await db.recordings.clear();
    await db.claims.clear();
    await db.media_cache.clear();
    await db.checklistResults.clear();
    await db.settings.clear();
    await db.license_state.clear();
  });

  afterEach(async () => {
    await db.recordings.clear();
    await db.claims.clear();
    await db.media_cache.clear();
    await db.checklistResults.clear();
    await db.settings.clear();
    await db.license_state.clear();
  });

  it('generates a complete ZIP claim kit with videos, stills, PDF, and dispute text', async () => {
    const awb = 'AWB_KIT_TEST_1001';

    // Seed Dispatch Recording
    await db.recordings.add({
      awb,
      orderId: 'ORD_1001',
      sku: 'SKU_JEANS_32',
      size: '32',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: Date.now() - 3600000,
      endedAt: Date.now() - 3570000,
      durationSec: 30,
      videoMime: 'video/mp4',
      videoBytes: 3_000_000,
      photoBytes: 150_000,
      photoCollage: true,
      vaultPath: `2026-11-03/Dispatch/${awb}`,
      demo: true,
      flagged: false
    });

    // Seed Claim
    await db.claims.add({
      awb,
      orderId: 'ORD_1001',
      marketplace: 'Meesho',
      courier: 'Delhivery',
      sku: 'SKU_JEANS_32',
      qty: 1,
      flagReason: 'Wrong/Swapped item',
      notes: 'Customer returned old rags instead of jeans',
      returnScanAt: Date.now() - 100000,
      deadlineAt: Date.now() + 72 * 3600 * 1000,
      status: 'pending',
      disputeText: ''
    });

    const result = await createClaimKit({
      awb,
      destination: 'zip'
    });

    expect(result.success).toBe(true);
    expect(result.mode).toBe('zip');
    expect(result.zipBlob).toBeDefined();
    expect(result.zipBlob!.size).toBeGreaterThan(100);

    // Verify packaged file inventory
    expect(result.filesCreated.some((f) => f.startsWith(`Dispatch_Video_${awb}`))).toBe(true);
    expect(result.filesCreated).toContain(`Claim_Summary_${awb}.pdf`);
    expect(result.filesCreated).toContain(`Dispute_Letter_${awb}.txt`);

    // Verify key frame stills were extracted
    const keyFrames = result.filesCreated.filter((f) => f.startsWith('Key_Frames/'));
    expect(keyFrames.length).toBeGreaterThan(0);

    // Verify claim database record updated
    const updatedClaim = await db.claims.where('awb').equals(awb).first();
    expect(updatedClaim?.claimKitGeneratedAt).toBeGreaterThan(0);
    expect(updatedClaim?.status).toBe('prepared');
  });

  it('handles missing return video gracefully with an informative warning', async () => {
    const awb = 'AWB_NO_RETURN_TEST_2002';

    await db.recordings.add({
      awb,
      orderId: 'ORD_2002',
      sku: 'SKU_TSHIRT_M',
      size: 'M',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Flipkart',
      type: 'dispatch',
      startedAt: Date.now() - 4000000,
      endedAt: Date.now() - 3970000,
      durationSec: 30,
      videoMime: 'video/mp4',
      videoBytes: 2_500_000,
      photoBytes: 120_000,
      photoCollage: true,
      vaultPath: `2026-11-03/Dispatch/${awb}`,
      demo: true,
      flagged: false
    });

    const result = await createClaimKit({
      awb,
      destination: 'zip'
    });

    expect(result.success).toBe(true);
    // Must contain warning about missing return video
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toContain('Return unboxing video was not recorded');
    expect(result.filesCreated.some((f) => f.startsWith(`Dispatch_Video_${awb}`))).toBe(true);
  });

  it('cancels kit generation cleanly when AbortSignal is triggered', async () => {
    const awb = 'AWB_CANCEL_TEST_3003';
    const controller = new AbortController();
    controller.abort(); // already aborted

    await expect(
      createClaimKit({
        awb,
        destination: 'zip',
        signal: controller.signal
      })
    ).rejects.toThrow();
  });

  it('handles name collisions in directory handles by appending (1), (2)', async () => {
    const existingDirs = new Set<string>(['ClaimKit_AWB_COLLISION', 'ClaimKit_AWB_COLLISION (1)']);

    // Mock FileSystemDirectoryHandle
    const mockParent = {
      getDirectoryHandle: async (name: string, opts?: { create?: boolean }) => {
        if (!opts?.create && existingDirs.has(name)) {
          return {} as FileSystemDirectoryHandle;
        }
        if (!opts?.create && !existingDirs.has(name)) {
          throw new Error('NotFoundError');
        }
        return { name } as unknown as FileSystemDirectoryHandle;
      }
    } as unknown as FileSystemDirectoryHandle;

    const res = await getUniqueKitDirectoryHandle(mockParent, 'ClaimKit_AWB_COLLISION');
    expect(res.folderName).toBe('ClaimKit_AWB_COLLISION (2)');
  });

  it('consumes free Claim Kit trial only after success and blocks second real kit', async () => {
    const awb = 'AWB_TRIAL_ONCE_01';
    const aborted = new AbortController();
    aborted.abort();
    await expect(
      createClaimKit({ awb, destination: 'zip', signal: aborted.signal })
    ).rejects.toThrow();

    // Cancelled attempt must NOT burn the free trial slot
    const first = await createClaimKit({ awb, destination: 'zip' });
    expect(first.success).toBe(true);

    // Second real attempt on Free tier MUST fail closed with FeatureLockedError
    await expect(createClaimKit({ awb: 'AWB_TRIAL_SECOND', destination: 'zip' })).rejects.toThrow(
      /ClaimRadar Pro/
    );
  });

  it('sanitizes unsafe AWB characters in kit filenames and preserves actual video extension', async () => {
    const awb = '../AWB:BAD/99';
    await db.recordings.add({
      awb,
      orderId: 'ORD_BAD',
      sku: 'SKU_BAD',
      size: 'M',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: Date.now() - 10_000,
      endedAt: Date.now(),
      durationSec: 10,
      videoMime: 'video/webm',
      videoBytes: 500,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: '2026-12-27/Dispatch/AWBBAD99',
      demo: true,
      flagged: false
    });
    const res = await createClaimKit({ awb, destination: 'zip' });
    expect(res.filesCreated.some((f) => f.includes('..') || f.includes(':'))).toBe(false);
    expect(res.filesCreated).toContain('Dispatch_Video_AWBBAD99.webm');
    expect(res.filesCreated).toContain('Claim_Summary_AWBBAD99.pdf');
  });

  it('compresses and blurs return unboxing video and key frames when configured', async () => {
    const awb = 'AWB_RETURN_COMPRESS_99';
    const thirtyMbBytes = 30 * 1024 * 1024;
    const twentyFiveMbBytes = 25 * 1024 * 1024;

    const fakeDispatch = new Blob(['dispatch-small'], { type: 'video/mp4' });
    const fakeReturn = new Blob(['return-large'], { type: 'video/mp4' });
    Object.defineProperty(fakeReturn, 'size', { value: thirtyMbBytes });

    const compressedReturn = new Blob(['return-compressed'], { type: 'video/mp4' });

    const dispatchRecId = await db.recordings.add({
      awb,
      orderId: 'ORD_RET_99',
      sku: 'SKU_RET_99',
      size: 'M',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: Date.now() - 7200_000,
      endedAt: Date.now() - 7170_000,
      durationSec: 30,
      videoMime: 'video/mp4',
      videoBytes: fakeDispatch.size,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: `2026-12-27/Dispatch/${awb}`,
      demo: true,
      flagged: false
    });
    const returnRecId = await db.recordings.add({
      awb,
      orderId: 'ORD_RET_99',
      sku: 'SKU_RET_99',
      size: 'M',
      qty: 1,
      courier: 'Delhivery',
      marketplace: 'Meesho',
      type: 'return',
      startedAt: Date.now() - 3600_000,
      endedAt: Date.now() - 3570_000,
      durationSec: 30,
      videoMime: 'video/mp4',
      videoBytes: thirtyMbBytes,
      photoBytes: 0,
      photoCollage: false,
      vaultPath: `2026-12-27/Return/${awb}`,
      demo: true,
      flagged: false
    });
    await db.media_cache.put({ id: dispatchRecId, video: fakeDispatch, savedAt: Date.now() });
    await db.media_cache.put({ id: returnRecId, video: fakeReturn, savedAt: Date.now() });

    const cacheSpy = vi.spyOn(db.media_cache, 'get').mockImplementation((async (id: number) => {
      if (id === returnRecId) return { id: returnRecId, video: fakeReturn, savedAt: Date.now() };
      if (id === dispatchRecId)
        return { id: dispatchRecId, video: fakeDispatch, savedAt: Date.now() };
      return undefined;
    }) as unknown as typeof db.media_cache.get);

    const reencodeSpy = vi
      .spyOn(videoProcessing, 'reencodeVideoToTargetSize')
      .mockImplementation(async (blob) => ({
        video: blob === fakeReturn ? compressedReturn : blob,
        format: 'video/mp4',
        reencoded: true,
        fileSizeBytes: blob === fakeReturn ? compressedReturn.size : blob.size
      }));
    const extractSpy = vi.spyOn(videoProcessing, 'extractKeyFrames');

    const res = await createClaimKit({
      awb,
      destination: 'zip',
      targetSizeBytes: twentyFiveMbBytes,
      blurAddress: true
    });

    expect(res.success).toBe(true);
    expect(reencodeSpy).toHaveBeenCalledTimes(2);
    expect(reencodeSpy).toHaveBeenNthCalledWith(
      2,
      fakeReturn,
      twentyFiveMbBytes,
      30,
      expect.objectContaining({ blurLabelAddress: true })
    );
    expect(extractSpy).toHaveBeenCalledWith(
      compressedReturn,
      [1.0, 4.0, 8.0],
      { blurLabelAddress: true }
    );

    cacheSpy.mockRestore();
    reencodeSpy.mockRestore();
    extractSpy.mockRestore();
  });
});
