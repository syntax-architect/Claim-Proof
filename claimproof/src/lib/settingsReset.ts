/* Reset All User Preferences to Factory Defaults (Rule 11 safe).
 *
 * STRICT SAFETY GUARD:
 * Resets ONLY user preferences (theme, language, pseudo-localization,
 * workspace mode, custom claim windows, barcode scanner config, recorder
 * preferences, audio beeps mute, telemetry opt-in).
 *
 * NEVER deletes or alters orders, batches, recordings, returnVideos,
 * checklistResults, claims, license_state, usage_counters, operators,
 * cancelledAwbs, skuCosts, skuLocations, rtoPincodes, vault handles,
 * media_cache, or any local Vault video files.
 */

import { resetCustomClaimWindows } from '../config/claimWindows';
import { RECORDER_CONFIG } from '../config/recorderConfig';
import { resetScannerSettings } from '../config/scannerConfig';
import { setSetting } from '../db/schema';
import { setTelemetryEnabled } from '../services/telemetry';
import { setBeepsMuted } from './audioBeeps';
import { PSEUDO_STORAGE_KEY, STORAGE_KEY as LOCALE_STORAGE_KEY } from './i18n';
import { applyTheme } from './theme';
import { setWorkspaceMode } from './workspaceMode';

export const PRIMARY_CAMERA_STORAGE_KEY = 'saboot_primary_camera_id';
export const VOICE_ENABLED_STORAGE_KEY = 'saboot_voice_enabled';
export const SETTINGS_RESET_EVENT = 'cp-settings-reset';

export async function resetAppSettingsToDefaults(): Promise<void> {
  // 1. Theme -> dark
  if (typeof document !== 'undefined') {
    applyTheme('dark');
    window.dispatchEvent(new CustomEvent('cp-theme-changed', { detail: 'dark' }));
  }

  // 2. Language -> English ('en') & pseudo-localization -> false
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
      localStorage.setItem(PSEUDO_STORAGE_KEY, 'false');
    } catch {
      /* storage restricted */
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = 'en';
    }
    window.dispatchEvent(new CustomEvent('cp-language-changed', { detail: 'en' }));
    window.dispatchEvent(new CustomEvent('cp-pseudo-changed', { detail: false }));
  }
  await setSetting('language', 'en').catch(() => undefined);

  // 3. Workspace mode -> essentials
  setWorkspaceMode('essentials');

  // 4. Custom marketplace claim windows -> defaults
  resetCustomClaimWindows();
  await setSetting('claim_windows_hours', {}).catch(() => undefined);

  // 5. Barcode scanner settings -> defaults
  await resetScannerSettings();

  // 6. Recorder preferences -> defaults (target size, max duration, primary camera, voice callouts on)
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(PRIMARY_CAMERA_STORAGE_KEY);
      localStorage.setItem(VOICE_ENABLED_STORAGE_KEY, 'true');
    } catch {
      /* storage restricted */
    }
  }
  await Promise.all([
    setSetting('target_video_size_mb', RECORDER_CONFIG.defaultTargetSizeMB).catch(() => undefined),
    setSetting('max_recording_duration_sec', RECORDER_CONFIG.defaultMaxDurationSec).catch(
      () => undefined
    ),
    setSetting('voice_enabled', true).catch(() => undefined)
  ]);

  // 7. Audio beeps mute -> false (beeps enabled)
  setBeepsMuted(false);

  // 8. Telemetry opt-in -> false
  await setTelemetryEnabled(false);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SETTINGS_RESET_EVENT));
  }
}
