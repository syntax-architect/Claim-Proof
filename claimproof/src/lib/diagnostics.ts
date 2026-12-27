/**
 * Zero-PII Diagnostic Info Collector for SABOOT Support.
 *
 * Collects ONLY technical capabilities, storage metrics, and browser specifications.
 * Strictly ensures that ZERO personal data (no customer details, order IDs,
 * AWBs, video paths, or label contents) is included in the diagnostic payload.
 */

import { BRAND } from '../config/brand';
import { getTodayUsage } from './quota';
import { getVaultStatus } from '../services/vaultWriter';
import { formatIST } from './dateUtils';
import { db } from '../db/schema';

export interface WorkstationDiagnostics {
  app: {
    name: string;
    version: string;
    timestampIST: string;
    environment: string;
  };
  system: {
    userAgent: string;
    platform: string;
    language: string;
    screenResolution: string;
    devicePixelRatio: number;
    online: boolean;
  };
  capabilities: {
    mediaDevices: boolean;
    nativeBarcodeDetector: boolean;
    fileSystemAccessApi: boolean;
    indexedDb: boolean;
    serviceWorker: boolean;
    webCodecs: boolean;
  };
  storage: {
    vaultMode: 'fs-api' | 'downloads' | 'permission' | 'unconfigured';
    quotaEstimatedMB?: number;
    quotaUsedMB?: number;
    indexedDbRecords: {
      ordersIndexed: number;
      recordingsIndexed: number;
      claimsTracked: number;
    };
  };
  license: {
    planTier: string;
    hasActiveToken: boolean;
  };
  todayActivityCounts: {
    labelsCroppedToday: number;
    awbsRecordedToday: number;
  };
  privacyNotice: string;
}

/**
 * Compiles a sanitized technical summary of the user's workstation.
 * Excludes any personal data, customer names, addresses, AWBs, order IDs, or video payloads.
 */
export async function getDiagnosticInfo(): Promise<WorkstationDiagnostics> {
  const isBrowser = typeof window !== 'undefined';
  const nav = isBrowser ? window.navigator : undefined;

  let vaultMode: 'fs-api' | 'downloads' | 'permission' | 'unconfigured' = 'unconfigured';
  try {
    const status = await getVaultStatus();
    vaultMode =
      status === 'connected'
        ? 'fs-api'
        : status === 'downloads'
          ? 'downloads'
          : status === 'permission'
            ? 'permission'
            : 'unconfigured';
  } catch {
    vaultMode = 'unconfigured';
  }

  let quotaEstimatedMB: number | undefined;
  let quotaUsedMB: number | undefined;

  if (nav?.storage?.estimate) {
    try {
      const est = await nav.storage.estimate();
      if (est.quota) quotaEstimatedMB = Math.round(est.quota / (1024 * 1024));
      if (est.usage) quotaUsedMB = Math.round(est.usage / (1024 * 1024));
    } catch {
      // Storage estimation failure handled silently
    }
  }

  let ordersIndexed = 0;
  let recordingsIndexed = 0;
  let claimsTracked = 0;
  let planTier = 'free';
  let hasActiveToken = false;
  let labelsCroppedToday = 0;
  let awbsRecordedToday = 0;

  try {
    ordersIndexed = await db.orders.count();
    recordingsIndexed = await db.recordings.count();
    claimsTracked = await db.claims.count();
    const lic = await db.license_state.get('active');
    if (lic?.value) {
      planTier = lic.value.plan ?? 'free';
      hasActiveToken = Boolean(lic.value.token);
    }
    const usage = await getTodayUsage();
    labelsCroppedToday = usage.labelsCropped;
    awbsRecordedToday = usage.awbsRecorded;
  } catch {
    // Database access errors in headless/test environments handled safely
  }

  return {
    app: {
      name: `${BRAND.name} Suite`,
      version: '1.0.0',
      timestampIST: formatIST(Date.now()),
      environment: 'Local-First Desktop PWA'
    },
    system: {
      userAgent: nav?.userAgent || 'Headless / Automated Test',
      platform: nav?.platform || 'Unknown',
      language: nav?.language || 'en-IN',
      screenResolution: isBrowser
        ? `${window.screen?.width || window.innerWidth || 0}x${window.screen?.height || window.innerHeight || 0}`
        : 'Headless',
      devicePixelRatio: isBrowser ? window.devicePixelRatio || 1 : 1,
      online: nav ? nav.onLine : true
    },
    capabilities: {
      mediaDevices: Boolean(nav?.mediaDevices?.getUserMedia),
      nativeBarcodeDetector: isBrowser && 'BarcodeDetector' in window,
      fileSystemAccessApi: isBrowser && 'showDirectoryPicker' in window,
      indexedDb: typeof indexedDB !== 'undefined',
      serviceWorker: Boolean(nav && 'serviceWorker' in nav),
      webCodecs: isBrowser && 'VideoEncoder' in window
    },
    storage: {
      vaultMode,
      quotaEstimatedMB,
      quotaUsedMB,
      indexedDbRecords: {
        ordersIndexed,
        recordingsIndexed,
        claimsTracked
      }
    },
    license: {
      planTier,
      hasActiveToken
    },
    todayActivityCounts: {
      labelsCroppedToday,
      awbsRecordedToday
    },
    privacyNotice:
      'Zero personal data policy: No order IDs, AWBs, customer identities, video frames, or label contents are included.'
  };
}

/**
 * Formats diagnostic info as formatted JSON string suitable for clipboard copying.
 */
export async function getFormattedDiagnosticString(): Promise<string> {
  const info = await getDiagnosticInfo();
  return JSON.stringify(info, null, 2);
}

const LAST_ERROR_KEY = 'saboot_last_error_scrubbed';

/**
 * Strictly scrubs file paths, emails, phone numbers, JWTs, AWBs, order IDs, and SKUs
 * so zero seller or customer PII can ever leave the device in a problem report (Rule 4).
 */
export function scrubSensitiveText(raw: string): string {
  if (!raw) return 'None';
  let out = String(raw);
  // Strip JWT / bearer tokens and common API key prefixes
  out = out.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[TOKEN_REDACTED]');
  out = out.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [TOKEN_REDACTED]');
  out = out.replace(/\b(?:sb_publishable_|sb_secret_|rzp_live_|rzp_test_|re_|sk_)[A-Za-z0-9_-]{8,}/g, '[KEY_REDACTED]');
  // Strip Windows paths (C:\Users\...)
  out = out.replace(/[A-Za-z]:\\[^\s"'`,;)]+/g, '[PATH_REDACTED]');
  // Strip POSIX home/user paths (/Users/..., /home/..., /mnt/..., etc.)
  out = out.replace(
    /\/(?:Users|home|mnt|tmp|var|opt|root|data|media|Volumes)\/[^\s"'`,;)]+/g,
    '[PATH_REDACTED]'
  );
  // Strip email addresses
  out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL_REDACTED]');
  // Strip dashed Order IDs (e.g. 404-1234567-8901234, OD-12345678)
  out = out.replace(/\b\d{3,}-\d{4,}-\d{4,}\b/g, '[ORDER_REDACTED]');
  out = out.replace(/\b(?:ORD|OD|SKU|AWB)[-_]?[A-Za-z0-9-]{3,}\b/gi, '[ID_REDACTED]');
  // Strip phone numbers (plain 10-13 digits or spaced/dashed Indian mobile numbers)
  out = out.replace(/(?:\+91[\s-]?)?\b\d{5}[\s-]\d{5}\b/g, '[NUMBER_REDACTED]');
  out = out.replace(/(?:\+91[\s-]?)?\b\d{10,13}\b/g, '[NUMBER_REDACTED]');
  // Strip long mixed alphanumeric tokens (>= 9 chars containing digits, typical AWBs)
  out = out.replace(/\b(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{9,}\b/g, '[ID_REDACTED]');
  return out.replace(/\s+/g, ' ').trim().slice(0, 300) || 'None';
}

export function recordLastError(message: string): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    sessionStorage.setItem(LAST_ERROR_KEY, scrubSensitiveText(message));
  } catch {
    /* ignore restricted storage */
  }
}

export function getLastScrubbedError(): string {
  if (typeof window === 'undefined' || !window.sessionStorage) return 'None';
  try {
    const val = sessionStorage.getItem(LAST_ERROR_KEY);
    return val ? scrubSensitiveText(val) : 'None';
  } catch {
    return 'None';
  }
}

export interface ProblemReportOptions {
  cameraMode?: string;
  lastError?: string;
}

/**
 * Builds a minimal, privacy-safe plain-text problem report containing ONLY:
 * app version, browser/OS string, vault status, camera mode, and scrubbed last error.
 */
export async function buildProblemReportText(opts?: ProblemReportOptions): Promise<string> {
  let vaultStatus: 'connected' | 'downloads' | 'unset' | 'permission' = 'unset';
  try {
    vaultStatus = await getVaultStatus();
  } catch {
    vaultStatus = 'unset';
  }

  const ua =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? scrubSensitiveText(navigator.userAgent)
      : 'Unknown';
  const cameraMode = opts?.cameraMode?.trim() ? scrubSensitiveText(opts.cameraMode.trim()) : 'unknown';
  const lastError = scrubSensitiveText(opts?.lastError ?? getLastScrubbedError());

  return [
    `${BRAND.name} Problem Report`,
    `App Version: 1.0.0`,
    `Timestamp: ${formatIST(Date.now())}`,
    `Browser / OS: ${ua}`,
    `Vault Status: ${vaultStatus}`,
    `Camera Mode: ${cameraMode}`,
    `Last Error: ${lastError}`,
    '',
    'Privacy: No AWBs, order IDs, SKUs, customer names, file paths, or videos are included.'
  ].join('\n');
}
