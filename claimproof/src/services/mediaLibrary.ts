/* Media library — replays recorded evidence inside the app without touching the
 * disk vault. Tries the IndexedDB blob cache first, then the on-disk vault. */

import { db, getSetting } from '../db/schema';
import {
  photoCollageFileName,
  resolveRecordingVideoFileName,
  vaultSubPath,
  videoFileName
} from '../lib/vaultPaths';

export interface RecordingMedia {
  videoUrl: string | null;
  photoUrl: string | null;
}

/** Maximum cached preview entries in IndexedDB `db.media_cache` (LRU). */
export const MEDIA_CACHE_MAX_ITEMS = 10;

/** Maximum total cached preview bytes in IndexedDB `db.media_cache` (50 MB LRU cap). */
export const MEDIA_CACHE_MAX_BYTES = 50 * 1024 * 1024;

export async function cacheRecordingMedia(
  id: number,
  video: Blob,
  photo: Blob | null
): Promise<void> {
  const byteSize = (video?.size ?? 0) + (photo?.size ?? 0);
  await db.media_cache.put({ id, video, photo: photo ?? undefined, byteSize, savedAt: Date.now() });
  await pruneMediaCache();
}

/**
 * Bounded LRU eviction policy for IndexedDB `db.media_cache` ONLY.
 * Evicts the oldest cached preview blobs when the cache exceeds either
 * `maxItems` (default 10) or `maxBytes` (default 50 MB).
 *
 * RULE 11: This function NEVER modifies `db.recordings` metadata
 * and NEVER touches or deletes any file in the user's local Vault folder.
 */
export async function pruneMediaCache(
  maxItems = MEDIA_CACHE_MAX_ITEMS,
  maxBytes = MEDIA_CACHE_MAX_BYTES
): Promise<number> {
  const entries = await db.media_cache.orderBy('savedAt').reverse().toArray();
  let totalBytes = 0;
  const toDelete: number[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const entryBytes =
      typeof entry.byteSize === 'number'
        ? entry.byteSize
        : (entry.video?.size ?? 0) + (entry.photo?.size ?? 0);
    if (i >= maxItems || (totalBytes + entryBytes > maxBytes && i > 0)) {
      toDelete.push(entry.id);
    } else {
      totalBytes += entryBytes;
    }
  }

  if (toDelete.length > 0) {
    await db.media_cache.bulkDelete(toDelete);
  }
  return toDelete.length;
}

async function readFromVault(id: number): Promise<RecordingMedia | null> {
  const rec = await db.recordings.get(id);
  if (!rec) return null;
  const vault = await getSetting<FileSystemDirectoryHandle | null>('vault_dir', null);
  if (!vault) return null;
  let dir: FileSystemDirectoryHandle = vault;
  for (const segment of vaultSubPath(rec.type, rec.startedAt, rec.awb).split('/')) {
    dir = await dir.getDirectoryHandle(segment);
  }
  const out: RecordingMedia = { videoUrl: null, photoUrl: null };
  const primaryName = resolveRecordingVideoFileName(rec);
  const legacyName = videoFileName(rec.awb, rec.videoMime);
  try {
    const handle = await dir.getFileHandle(primaryName);
    out.videoUrl = URL.createObjectURL(await handle.getFile());
  } catch {
    if (legacyName !== primaryName) {
      try {
        const legacyHandle = await dir.getFileHandle(legacyName);
        out.videoUrl = URL.createObjectURL(await legacyHandle.getFile());
      } catch {
        /* video missing on disk */
      }
    }
  }
  if (rec.photoCollage) {
    try {
      const handle = await dir.getFileHandle(photoCollageFileName(rec.awb));
      out.photoUrl = URL.createObjectURL(await handle.getFile());
    } catch {
      /* collage missing on disk */
    }
  }
  return out.videoUrl || out.photoUrl ? out : null;
}

export async function loadRecordingMedia(id: number): Promise<RecordingMedia | null> {
  const cached = await db.media_cache.get(id);
  if (cached && (cached.video || cached.photo)) {
    return {
      videoUrl: cached.video ? URL.createObjectURL(cached.video) : null,
      photoUrl: cached.photo ? URL.createObjectURL(cached.photo) : null
    };
  }
  try {
    return await readFromVault(id);
  } catch {
    return null;
  }
}
