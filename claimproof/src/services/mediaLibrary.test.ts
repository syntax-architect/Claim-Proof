import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import {
  cacheRecordingMedia,
  MEDIA_CACHE_MAX_ITEMS,
  pruneMediaCache
} from './mediaLibrary';

describe('mediaLibrary LRU eviction (Rule 11 safe)', () => {
  beforeEach(async () => {
    await db.media_cache.clear();
    await db.recordings.clear();
  });

  it('evicts oldest cached preview blobs when item count exceeds cap', async () => {
    const baseTime = 1_700_000_000_000;
    const total = MEDIA_CACHE_MAX_ITEMS + 3;

    for (let i = 1; i <= total; i++) {
      await db.recordings.put({
        id: i,
        awb: `AWB${i}`,
        orderId: `ORD${i}`,
        sku: 'SKU-1',
        size: 'M',
        qty: 1,
        courier: 'Delhivery',
        marketplace: 'Meesho',
        type: 'dispatch',
        startedAt: baseTime + i * 1000,
        endedAt: baseTime + i * 1000 + 10_000,
        durationSec: 10,
        videoMime: 'video/mp4',
        videoBytes: 100,
        photoCollage: false,
        photoBytes: 0,
        flagged: false,
        demo: false,
        vaultPath: `2026-01-01/Dispatch/AWB${i}`
      });
      await db.media_cache.put({
        id: i,
        video: new Blob([new Uint8Array(100)], { type: 'video/mp4' }),
        savedAt: baseTime + i * 1000
      });
    }

    const evicted = await pruneMediaCache(MEDIA_CACHE_MAX_ITEMS, 50 * 1024 * 1024);
    expect(evicted).toBe(3);

    const remainingIds = (await db.media_cache.toArray()).map((r) => r.id).sort((a, b) => a - b);
    expect(remainingIds).toHaveLength(MEDIA_CACHE_MAX_ITEMS);
    expect(remainingIds).not.toContain(1);
    expect(remainingIds).not.toContain(2);
    expect(remainingIds).not.toContain(3);
    expect(remainingIds).toContain(total);

    // RULE 11: db.recordings metadata must remain completely untouched
    expect(await db.recordings.count()).toBe(total);
  });

  it('evicts oldest cached preview blobs when byte size exceeds cap without touching recordings or vault', async () => {
    const baseTime = 1_700_000_000_000;
    const removeEntrySpy = vi.fn();
    const fakeVault = { removeEntry: removeEntrySpy };
    vi.stubGlobal('showDirectoryPicker', vi.fn(() => Promise.resolve(fakeVault)));

    // Insert 4 items of 400 bytes each (1,600 bytes total) with 900 byte cap -> keeps newest 2 (800 bytes)
    for (let i = 1; i <= 4; i++) {
      await db.media_cache.put({
        id: i,
        video: new Blob([new Uint8Array(400)], { type: 'video/mp4' }),
        byteSize: 400,
        savedAt: baseTime + i * 1000
      });
    }

    const evicted = await pruneMediaCache(10, 900);
    expect(evicted).toBe(2);

    const remaining = await db.media_cache.toArray();
    expect(remaining.map((r) => r.id).sort((a, b) => a - b)).toEqual([3, 4]);
    // RULE 11: Vault files must NEVER be deleted
    expect(removeEntrySpy).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it('automatically prunes on cacheRecordingMedia insert', async () => {
    for (let i = 1; i <= MEDIA_CACHE_MAX_ITEMS + 2; i++) {
      await cacheRecordingMedia(
        i,
        new Blob([new Uint8Array(64)], { type: 'video/mp4' }),
        null
      );
      await new Promise((r) => setTimeout(r, 2));
    }

    expect(await db.media_cache.count()).toBeLessThanOrEqual(MEDIA_CACHE_MAX_ITEMS);
  });
});
