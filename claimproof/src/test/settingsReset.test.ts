// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, getSetting, setSetting } from '../db/schema';
import {
  getCustomClaimWindows,
  saveCustomClaimWindowHours
} from '../config/claimWindows';
import { RECORDER_CONFIG } from '../config/recorderConfig';
import {
  DEFAULT_SCANNER_SETTINGS,
  getScannerSettings,
  saveScannerSettings
} from '../config/scannerConfig';
import { isBeepsMuted, setBeepsMuted } from '../lib/audioBeeps';
import { PSEUDO_STORAGE_KEY, STORAGE_KEY as LOCALE_STORAGE_KEY } from '../lib/i18n';
import {
  PRIMARY_CAMERA_STORAGE_KEY,
  resetAppSettingsToDefaults,
  VOICE_ENABLED_STORAGE_KEY
} from '../lib/settingsReset';
import { applyTheme, currentTheme } from '../lib/theme';
import { getWorkspaceMode, setWorkspaceMode } from '../lib/workspaceMode';
import { isTelemetryEnabled, setTelemetryEnabled } from '../services/telemetry';

describe('resetAppSettingsToDefaults (Rule 11 safe preference reset)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await Promise.all([
      db.orders.clear(),
      db.batches.clear(),
      db.recordings.clear(),
      db.returnVideos.clear(),
      db.checklistResults.clear(),
      db.claims.clear(),
      db.license_state.clear(),
      db.usage_counters.clear(),
      db.operators.clear(),
      db.cancelledAwbs.clear(),
      db.skuCosts.clear(),
      db.skuLocations.clear(),
      db.rtoPincodes.clear(),
      db.settings.clear(),
      db.vault.clear()
    ]);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('resets every user preference to factory defaults while keeping all business data 100% intact', async () => {
    const now = Date.UTC(2026, 11, 27, 9, 0, 0);

    // Seed critical user data (MUST remain completely untouched)
    const orderId = await db.orders.add({
      sourceFile: 'meesho.pdf',
      page: 1,
      invoiceTotal: 499,
      contentBox: { x: 0, y: 0, w: 288, h: 432 },
      awb: 'AWB-SAFE-001',
      orderId: 'ORD-SAFE-001',
      sku: 'KURTI-M',
      size: 'M',
      color: 'Red',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      batchId: 'BATCH-SAFE',
      createdAt: now
    });
    const recId = await db.recordings.add({
      awb: 'AWB-SAFE-001',
      orderId: 'ORD-SAFE-001',
      sku: 'KURTI-M',
      size: 'M',
      qty: 1,
      courier: 'Valmo',
      marketplace: 'Meesho',
      type: 'dispatch',
      startedAt: now,
      endedAt: now + 10_000,
      durationSec: 10,
      videoMime: 'video/mp4',
      videoBytes: 123456,
      photoBytes: 1234,
      photoCollage: true,
      vaultPath: '2026-12-27/Dispatch/AWB-SAFE-001',
      demo: false,
      flagged: false
    });
    const claimId = await db.claims.add({
      awb: 'AWB-SAFE-001',
      orderId: 'ORD-SAFE-001',
      marketplace: 'Meesho',
      courier: 'Valmo',
      sku: 'KURTI-M',
      qty: 1,
      flagReason: 'Damaged',
      notes: 'Keep safe',
      returnScanAt: now + 5000,
      deadlineAt: now + 168 * 3_600_000,
      status: 'pending',
      disputeText: ''
    });
    await db.license_state.put({
      key: 'active',
      value: {
        token: 'signed.test.jwt',
        plan: 'warehouse',
        seats: 3,
        deviceHash: 'abc123',
        activatedAt: now,
        expiresAt: now + 86_400_000,
        lastSeenAt: now
      } as unknown as Parameters<typeof db.license_state.put>[0]['value']
    });
    await db.usage_counters.put({
      date: '2026-12-27',
      labelsCropped: 4,
      awbsRecorded: 2,
      lastSeenAt: now
    });
    await db.operators.add({
      name: 'Anita',
      role: 'operator',
      pinHash: 'hash',
      pinSalt: 'salt',
      active: true,
      createdAt: now
    });

    // Mutate every preference away from defaults
    applyTheme('light');
    localStorage.setItem(LOCALE_STORAGE_KEY, 'hi');
    localStorage.setItem(PSEUDO_STORAGE_KEY, 'true');
    await setSetting('language', 'hi');
    setWorkspaceMode('full');
    saveCustomClaimWindowHours('Meesho', 48);
    await saveScannerSettings({
      prefix: 'TRK-',
      suffix: 'Tab',
      minLength: 8,
      debounceMs: 2500,
      caseHandling: 'lowercase',
      stripNoise: false
    });
    await setSetting('target_video_size_mb', 50);
    await setSetting('max_recording_duration_sec', 600);
    localStorage.setItem(PRIMARY_CAMERA_STORAGE_KEY, 'usb-cam-99');
    localStorage.setItem(VOICE_ENABLED_STORAGE_KEY, 'false');
    await setSetting('voice_enabled', false);
    setBeepsMuted(true);
    await setTelemetryEnabled(true);

    // Execute reset
    await resetAppSettingsToDefaults();

    // Assert every preference reverted to factory defaults
    expect(currentTheme()).toBe('dark');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(localStorage.getItem(PSEUDO_STORAGE_KEY)).toBe('false');
    expect(await getSetting('language', '')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(getWorkspaceMode()).toBe('essentials');
    expect(getCustomClaimWindows()).toEqual({});
    expect(await getSetting('claim_windows_hours', null)).toEqual({});
    expect(getScannerSettings()).toEqual(DEFAULT_SCANNER_SETTINGS);
    expect(await getSetting('target_video_size_mb', 0)).toBe(RECORDER_CONFIG.defaultTargetSizeMB);
    expect(await getSetting('max_recording_duration_sec', 0)).toBe(
      RECORDER_CONFIG.defaultMaxDurationSec
    );
    expect(localStorage.getItem(PRIMARY_CAMERA_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(VOICE_ENABLED_STORAGE_KEY)).toBe('true');
    expect(await getSetting('voice_enabled', false)).toBe(true);
    expect(isBeepsMuted()).toBe(false);
    expect(isTelemetryEnabled()).toBe(false);

    // Assert all business & evidence records remain completely intact (Rule 11)
    expect(await db.orders.get(orderId)).toMatchObject({ awb: 'AWB-SAFE-001' });
    expect(await db.recordings.get(recId)).toMatchObject({ awb: 'AWB-SAFE-001' });
    expect(await db.claims.get(claimId)).toMatchObject({ awb: 'AWB-SAFE-001' });
    expect((await db.license_state.get('active'))?.value.plan).toBe('warehouse');
    expect((await db.usage_counters.get('2026-12-27'))?.awbsRecorded).toBe(2);
    expect(await db.operators.count()).toBe(1);
  });
});
