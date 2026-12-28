/**
 * Recorder & Video Configuration for SABOOT.
 *
 * Single source of truth: defaultTargetSizeMB is derived directly from
 * MARKETPLACE_LIMITS.Unknown.maxVideoMB so the recorder, Settings, and Claim Kit
 * never disagree. Marketplace upload limits themselves are flagged `verified: false`
 * until officially confirmed.
 */

import { MARKETPLACE_LIMITS } from './marketplaceLimits';

export const RECORDER_CONFIG = {
  // Default target video file size in MB (single source of truth from marketplaceLimits.ts)
  defaultTargetSizeMB: MARKETPLACE_LIMITS.Unknown.maxVideoMB as number,
  // Default maximum recording duration safeguard in seconds (5 minutes; ~45 MB at 1.2 Mbps)
  defaultMaxDurationSec: 300 as number,
  // Video recording bitrate in bps (~1.2 Mbps = ~150 KB/sec)
  videoBitsPerSecond: 1_200_000,
  // Approximate bytes per second
  bytesPerSecond: 150_000,
  // Minimum elapsed time before scanning the same AWB triggers stop (bounce guard in seconds)
  duplicateBounceGuardSec: 2
} as const;
