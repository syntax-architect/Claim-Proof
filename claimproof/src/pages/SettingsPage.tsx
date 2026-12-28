import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  Cable,
  Clock,
  Database,
  Download,
  ExternalLink,
  FileText,
  FolderCheck,
  FolderOpen,
  HardDrive,
  Info,
  Languages,
  LifeBuoy,
  QrCode,
  RotateCcw,
  ScanBarcode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Usb,
  Video,
  Volume2
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BRAND } from '../config/brand';
import { db, getSetting, setSetting } from '../db/schema';
import { connectVault, getVaultStatus } from '../services/vaultWriter';
import { getSupportWhatsAppNumber } from '../config/support';
import { buildProblemReportText } from '../lib/diagnostics';
import {
  BACKUP_TABLE_NAMES,
  buildFullBackupPayload,
  parseAndValidateBackup,
  restoreBackupMerge,
  type BackupTableName,
  type SabootBackupPayload
} from '../services/backupService';
import { isPhonePairingConfigured, pairingQrPayload } from '../services/phonePairing';
import { formatISTShort } from '../lib/dateUtils';
import { cn, downloadBlob } from '../lib/utils';
import { Badge, Button, Card, PageHeader, StatusDot, Toggle, useToast } from '../components/ui';
import { isBeepsMuted, setBeepsMuted } from '../lib/audioBeeps';
import { isTelemetryEnabled, setTelemetryEnabled } from '../services/telemetry';
import { useI18n } from '../lib/i18n';
import { useWorkspaceMode } from '../lib/workspaceMode';
import { useOfflineAction } from '../providers/OfflineActionProvider';
import { recalculateClaimsForMarketplace } from '../services/claimEngine';
import { StorageProtectionCard } from '../components/settings/StorageProtectionCard';
import { AccountPanel } from '../components/account/AccountPanel';
import { isAccountAuthConfigured } from '../services/accountAuthService';
import { navigateTo } from '../lib/router';
import { RECORDER_CONFIG } from '../config/recorderConfig';
import { resetAppSettingsToDefaults } from '../lib/settingsReset';
import {
  MARKETPLACE_CLAIM_WINDOWS,
  UNVERIFIED_LABEL,
  getCustomClaimWindows,
  saveCustomClaimWindowHours,
  resetSingleClaimWindow,
  resetCustomClaimWindows,
  isClaimWindowUnverified
} from '../config/claimWindows';
import {
  getScannerSettings,
  saveScannerSettings,
  SCANNER_SETTINGS_CHANGED_EVENT,
  type ScannerSettings,
  type ScannerSuffix,
  type CaseHandling
} from '../config/scannerConfig';
import type { Marketplace } from '../types';

const CLAIM_MARKETPLACES: Marketplace[] = [
  'Meesho',
  'Flipkart',
  'Amazon',
  'AJIO',
  'Snapdeal',
  'Myntra',
  'GlowRoad'
];

function Section({
  icon: Icon,
  title,
  sub,
  children
}: {
  icon: typeof HardDrive;
  title: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-proof-500/25 bg-proof-500/12 text-proof-300">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="font-display text-base font-bold text-white">{title}</div>
          {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

export default function SettingsPage() {
  const toast = useToast();
  const { lang, setLang, t, pseudoMode, setPseudoMode } = useI18n();
  const { guardOnlineAction } = useOfflineAction();
  const [workspaceMode, setWorkspaceMode] = useWorkspaceMode();
  const [connecting, setConnecting] = useState(false);
  const [sampleQr, setSampleQr] = useState<string | null>(null);
  const [beepsMuted, setBeepsMutedState] = useState(() => isBeepsMuted());
  const [telemetryEnabled, setTelemetryEnabledState] = useState(() => isTelemetryEnabled());
  const [targetSizeMB, setTargetSizeMB] = useState<number>(RECORDER_CONFIG.defaultTargetSizeMB);
  const [maxDurationSec, setMaxDurationSec] = useState<number>(
    RECORDER_CONFIG.defaultMaxDurationSec
  );
  const [customClaimWindows, setCustomClaimWindowsState] = useState<
    Partial<Record<Marketplace, number>>
  >(() => getCustomClaimWindows());
  const [scannerSettings, setScannerSettings] = useState<ScannerSettings>(() =>
    getScannerSettings()
  );

  useEffect(() => {
    const onTelemetryChanged = () => setTelemetryEnabledState(isTelemetryEnabled());
    window.addEventListener('cp-telemetry-changed', onTelemetryChanged);
    return () => window.removeEventListener('cp-telemetry-changed', onTelemetryChanged);
  }, []);

  useEffect(() => {
    const onClaimWindowsChanged = () => setCustomClaimWindowsState(getCustomClaimWindows());
    const onScannerChanged = () => setScannerSettings(getScannerSettings());
    const onSettingsReset = () => {
      setBeepsMutedState(isBeepsMuted());
      setTelemetryEnabledState(isTelemetryEnabled());
      setTargetSizeMB(RECORDER_CONFIG.defaultTargetSizeMB);
      setMaxDurationSec(RECORDER_CONFIG.defaultMaxDurationSec);
      setCustomClaimWindowsState(getCustomClaimWindows());
      setScannerSettings(getScannerSettings());
    };
    window.addEventListener('cp-claim-windows-changed', onClaimWindowsChanged);
    window.addEventListener(SCANNER_SETTINGS_CHANGED_EVENT, onScannerChanged);
    window.addEventListener('cp-settings-reset', onSettingsReset);
    return () => {
      window.removeEventListener('cp-claim-windows-changed', onClaimWindowsChanged);
      window.removeEventListener(SCANNER_SETTINGS_CHANGED_EVENT, onScannerChanged);
      window.removeEventListener('cp-settings-reset', onSettingsReset);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getSetting('target_video_size_mb', RECORDER_CONFIG.defaultTargetSizeMB).then((v) => {
      if (!cancelled) setTargetSizeMB(v);
    });
    void getSetting('max_recording_duration_sec', RECORDER_CONFIG.defaultMaxDurationSec).then((v) => {
      if (!cancelled) setMaxDurationSec(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClaimWindowChange = (m: Marketplace, valStr: string) => {
    const prevHours = customClaimWindows[m] ?? MARKETPLACE_CLAIM_WINDOWS[m]?.hours ?? 72;
    const val = Math.max(1, Math.min(2160, Number(valStr) || 1));
    saveCustomClaimWindowHours(m, val);
    setCustomClaimWindowsState((prev) => ({ ...prev, [m]: val }));
    void setSetting('claim_windows_hours', { ...getCustomClaimWindows(), [m]: val });
    void recalculateClaimsForMarketplace(m, val, prevHours);
    toast.success(
      t('settings.claimWindows.toastUpdated'),
      t('settings.claimWindows.toastUpdatedBody', {
        name: MARKETPLACE_CLAIM_WINDOWS[m]?.displayName || m,
        hours: val
      })
    );
  };

  const handleResetSingleWindow = (m: Marketplace) => {
    const prevHours = customClaimWindows[m] ?? MARKETPLACE_CLAIM_WINDOWS[m]?.hours ?? 72;
    resetSingleClaimWindow(m);
    setCustomClaimWindowsState((prev) => {
      const next = { ...prev };
      delete next[m];
      return next;
    });
    void setSetting('claim_windows_hours', getCustomClaimWindows());
    const defaultHours = MARKETPLACE_CLAIM_WINDOWS[m]?.hours ?? 72;
    void recalculateClaimsForMarketplace(m, defaultHours, prevHours);
    toast.info(
      t('settings.claimWindows.toastResetOne'),
      t('settings.claimWindows.toastResetOneBody', {
        name: MARKETPLACE_CLAIM_WINDOWS[m]?.displayName || m
      })
    );
  };

  const handleResetAllWindows = () => {
    resetCustomClaimWindows();
    setCustomClaimWindowsState({});
    void setSetting('claim_windows_hours', {});
    toast.info(t('settings.claimWindows.toastResetAll'));
  };

  const vaultStatus = useLiveQuery(() => getVaultStatus(), []);
  const paired = isPhonePairingConfigured();

  async function onConnectVault() {
    setConnecting(true);
    try {
      const mode = await connectVault();
      if (mode === 'fs-api') {
        toast.success(t('settings.vault.toastConnected'), t('settings.vault.toastConnectedBody'));
      } else {
        toast.info(t('settings.vault.toastDownloads'), t('settings.vault.toastDownloadsBody'));
      }
    } catch {
      toast.warn(t('settings.vault.toastCancelled'));
    } finally {
      setConnecting(false);
    }
  }

  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    data: SabootBackupPayload;
    counts: Record<BackupTableName, number>;
    totalRecords: number;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resettingSettings, setResettingSettings] = useState(false);

  async function confirmResetSettings() {
    if (resettingSettings) return;
    setResettingSettings(true);
    try {
      await resetAppSettingsToDefaults();
      setResetModalOpen(false);
      toast.success(t('settings.reset.successTitle'), t('settings.reset.successBody'));
    } catch {
      toast.error(
        t('settings.reset.title'),
        'Could not reset all preferences right now. Please try again.'
      );
    } finally {
      setResettingSettings(false);
    }
  }

  async function exportData() {
    try {
      const payload = await buildFullBackupPayload();
      downloadBlob(
        new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
        `${BRAND.shortName.toLowerCase()}_backup_${Date.now()}.json`
      );
      toast.success(t('settings.data.backupExported'), t('settings.data.backupExportedBody'));
    } catch (err) {
      toast.error(
        t('settings.data.restoreFailed'),
        err instanceof Error
          ? `${err.message}. Please retry exporting your backup.`
          : 'Could not export backup. Please retry.'
      );
    }
  }

  async function handleRestoreFileSelected(file: File | null) {
    if (!file) return;
    try {
      const text = await file.text();
      const validated = parseAndValidateBackup(text);
      if (!validated.ok) {
        setRestorePreview(null);
        toast.error(t('settings.data.restoreFailed'), validated.error);
        return;
      }
      setRestorePreview({
        data: validated.data,
        counts: validated.counts,
        totalRecords: validated.totalRecords
      });
    } catch {
      setRestorePreview(null);
      toast.error(
        t('settings.data.restoreFailed'),
        'Could not read the selected file. Please choose a readable .json backup.'
      );
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  }

  async function confirmRestoreMerge() {
    if (!restorePreview || restoring) return;
    setRestoring(true);
    try {
      const result = await restoreBackupMerge(restorePreview.data);
      setRestorePreview(null);
      toast.success(
        t('settings.data.restoreSuccess'),
        t('settings.data.restoreSuccessBody', {
          inserted: String(result.inserted),
          updated: String(result.updated),
          skipped: String(result.skippedNewer)
        })
      );
    } catch (err) {
      toast.error(
        t('settings.data.restoreFailed'),
        err instanceof Error ? err.message : 'Unable to merge backup into local database.'
      );
    } finally {
      setRestoring(false);
    }
  }

  const [problemReportText, setProblemReportText] = useState<string | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const reportCloseRef = useRef<HTMLDivElement | null>(null);
  const reportTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (problemReportText === null) {
      if (reportTriggerRef.current) {
        reportTriggerRef.current.focus();
        reportTriggerRef.current = null;
      }
      return;
    }
    reportCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setProblemReportText(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [problemReportText]);

  async function openProblemReport() {
    reportTriggerRef.current = document.activeElement as HTMLElement | null;
    setLoadingReport(true);
    try {
      const text = await buildProblemReportText({
        cameraMode: typeof localStorage !== 'undefined'
          ? localStorage.getItem('saboot_last_camera_mode') || 'unknown'
          : 'unknown'
      });
      setProblemReportText(text);
    } catch {
      toast.error(
        t('settings.report.modalTitle'),
        'Could not build the problem report right now. Please try again.'
      );
    } finally {
      setLoadingReport(false);
    }
  }

  async function previewPairingQr() {
    try {
      const { renderUpiQr } = await import('../lib/upi');
      const qr = await renderUpiQr(pairingQrPayload('482913'), 160);
      setSampleQr(qr);
    } catch {
      toast.error(
        t('settings.phone.title'),
        'Could not generate sample pairing QR code. Please try again.'
      );
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={HardDrive}
        kicker={t('settings.kicker')}
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {isAccountAuthConfigured() && (
          <Section
            icon={ShieldCheck}
            title={t('account.sectionTitle')}
            sub={t('account.sectionSub')}
          >
            <AccountPanel variant="settings" />
          </Section>
        )}

        <Section
          icon={Sparkles}
          title={t('settings.workspace.title')}
          sub={t('settings.workspace.sub')}
        >
          <div
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            data-testid="settings-workspace-mode-picker"
          >
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('essentials');
                toast.success(
                  t('settings.workspace.updatedTitle'),
                  t('settings.workspace.essentialsActive')
                );
              }}
              className={cn(
                'flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors',
                workspaceMode === 'essentials'
                  ? 'border-proof-400 bg-proof-500/15 text-white'
                  : 'border-line bg-ink-950/60 text-slate-400 hover:border-line-bright hover:text-slate-200'
              )}
              data-testid="workspace-mode-essentials"
            >
              <div>
                <div className="text-sm font-semibold">{t('settings.workspace.essentialsTitle')}</div>
                <div className="text-[11px] text-slate-400">{t('settings.workspace.essentialsSub')}</div>
              </div>
              {workspaceMode === 'essentials' && <StatusDot tone="proof" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('full');
                toast.success(
                  t('settings.workspace.updatedTitle'),
                  t('settings.workspace.fullActive')
                );
              }}
              className={cn(
                'flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors',
                workspaceMode === 'full'
                  ? 'border-proof-400 bg-proof-500/15 text-white'
                  : 'border-line bg-ink-950/60 text-slate-400 hover:border-line-bright hover:text-slate-200'
              )}
              data-testid="workspace-mode-full"
            >
              <div>
                <div className="text-sm font-semibold">{t('settings.workspace.fullTitle')}</div>
                <div className="text-[11px] text-slate-400">{t('settings.workspace.fullSub')}</div>
              </div>
              {workspaceMode === 'full' && <StatusDot tone="proof" />}
            </button>
          </div>
        </Section>

        <Section
          icon={Languages}
          title={t('settings.languageTitle')}
          sub={t('settings.languageSub')}
        >
          <div className="space-y-4">
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              data-testid="settings-language-picker"
            >
              <button
                type="button"
                onClick={() => {
                  setLang('en');
                  toast.success(t('common.saved'), t('settings.lang.savedEn'));
                }}
                className={cn(
                  'flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors',
                  lang === 'en'
                    ? 'border-proof-400 bg-proof-500/15 text-white shadow-[0_0_12px_rgba(201,164,92,0.15)]'
                    : 'border-line bg-ink-950/60 text-slate-400 hover:border-line-bright hover:text-slate-200'
                )}
                data-testid="lang-option-en"
              >
                <div>
                  <div className="font-semibold text-sm">{t('settings.langEnglish')}</div>
                  <div className="text-[11px] text-slate-400">{t('settings.lang.enSub')}</div>
                </div>
                {lang === 'en' && <StatusDot tone="proof" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setLang('hi');
                  toast.success(t('common.saved'), t('settings.lang.savedHi'));
                }}
                className={cn(
                  'flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors',
                  lang === 'hi'
                    ? 'border-proof-400 bg-proof-500/15 text-white shadow-[0_0_12px_rgba(201,164,92,0.15)]'
                    : 'border-line bg-ink-950/60 text-slate-400 hover:border-line-bright hover:text-slate-200'
                )}
                data-testid="lang-option-hi"
              >
                <div>
                  <div className="font-semibold text-sm">{t('settings.langHindi')}</div>
                  <div className="text-[11px] text-slate-400">{t('settings.lang.hiSub')}</div>
                </div>
                {lang === 'hi' && <StatusDot tone="proof" />}
              </button>
            </div>

            {import.meta.env.DEV && (
              <div className="border-t border-line/60 pt-3">
                <Toggle
                  checked={pseudoMode}
                  onChange={(enabled) => {
                    setPseudoMode(enabled);
                    toast.info(
                      enabled ? t('settings.pseudo.enabled') : t('settings.pseudo.disabled'),
                      t('settings.pseudo.desc')
                    );
                  }}
                  label={t('settings.pseudo.label')}
                  hint={t('settings.pseudo.hint')}
                />
              </div>
            )}
          </div>
        </Section>
        <Section
          icon={FolderOpen}
          title={t('settings.vault.title')}
          sub={t('settings.vault.sub')}
        >
          <div className="glass-soft flex flex-col gap-3 p-4">
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <StatusDot tone={vaultStatus === 'connected' ? 'proof' : 'warn'} />
                {vaultStatus === 'connected'
                  ? t('settings.vault.connected')
                  : vaultStatus === 'permission'
                    ? t('settings.vault.permission')
                    : vaultStatus === 'downloads'
                      ? t('settings.vault.downloads')
                      : t('settings.vault.unset')}
              </div>
              <Button
                variant={vaultStatus === 'connected' ? 'secondary' : 'primary'}
                size="sm"
                className="w-full whitespace-nowrap sm:w-auto"
                icon={FolderCheck}
                loading={connecting}
                onClick={() => void onConnectVault()}
              >
                {vaultStatus === 'connected'
                  ? t('settings.vault.reconnect')
                  : t('settings.vault.connect')}
              </Button>
            </div>
            <div className="rounded-lg border border-line bg-ink-950/70 p-3 font-mono text-[11px] leading-relaxed text-slate-500">
              {'<vault>\\<YYYY-MM-DD>\\<Dispatch|Return>\\<AWB>\\'}
              <br />
              {'{AWB}_Video.mp4 · {AWB}_Photo_Collage.jpg'}
            </div>
            <div className="text-[11px] text-slate-500">
              {t('settings.vault.folderHintPrefix')}{' '}
              <span className="font-mono text-slate-400">{BRAND.defaultVaultFolder}</span>{' '}
              {t('settings.vault.folderHintSuffix')}
            </div>
          </div>
        </Section>

        <Section
          icon={Smartphone}
          title={t('settings.phone.title')}
          sub={t('settings.phone.sub')}
        >
          <div className="glass-soft flex flex-col gap-3 p-4">
            {paired ? (
              <>
                <div className="flex items-center gap-2 text-sm text-slate-300">
                  <StatusDot tone="proof" pulse />
                  {t('settings.phone.ready')}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={QrCode}
                  onClick={() => void previewPairingQr()}
                >
                  {t('settings.phone.previewQr')}
                </Button>
                {sampleQr && (
                  <div className="flex items-center gap-3">
                    <img
                      src={sampleQr}
                      alt={t('settings.phone.sampleQrAlt')}
                      className="qr-plate h-24 w-24 rounded-lg p-1"
                    />
                    <div className="text-[11px] text-slate-500">
                      {t('settings.phone.sampleQrNote')}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <StatusDot tone="warn" />
                  {t('settings.phone.notConfigured')}
                </div>
                <div className="text-[11px] leading-relaxed text-slate-400">
                  {t('settings.phone.notConfiguredBody')}
                </div>
              </>
            )}
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <Usb className="h-3.5 w-3.5" /> {t('settings.phone.usbHint')}
              <Cable className="h-3.5 w-3.5" />
            </div>
          </div>
        </Section>

        <Section
          icon={ScanBarcode}
          title={t('settings.scanner.title')}
          sub={t('settings.scanner.sub')}
        >
          <div className="glass-soft flex flex-col gap-3 p-4">
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-300">{t('settings.scanner.desc')}</div>
              <Button
                variant="secondary"
                size="sm"
                className="w-full whitespace-nowrap sm:w-auto"
                icon={ScanBarcode}
                onClick={() => navigateTo('scanner-test')}
              >
                {t('settings.scanner.openWorkbench')}
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
              <div>
                <label
                  htmlFor="settings-scanner-suffix"
                  className="text-[11px] font-medium text-slate-400"
                >
                  {t('settings.scanner.suffixLabel')}
                </label>
                <select
                  id="settings-scanner-suffix"
                  value={scannerSettings.suffix}
                  onChange={async (e) => {
                    const next = await saveScannerSettings({
                      suffix: e.target.value as ScannerSuffix
                    });
                    setScannerSettings(next);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-ink-950 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="EnterOrTab">{t('settings.scanner.suffixEnterOrTab')}</option>
                  <option value="Enter">{t('settings.scanner.suffixEnter')}</option>
                  <option value="Tab">{t('settings.scanner.suffixTab')}</option>
                  <option value="None">{t('settings.scanner.suffixNone')}</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="settings-scanner-min-len"
                  className="text-[11px] font-medium text-slate-400"
                >
                  {t('settings.scanner.minLenLabel')}
                </label>
                <input
                  id="settings-scanner-min-len"
                  type="number"
                  min={1}
                  max={64}
                  value={scannerSettings.minLength}
                  onChange={async (e) => {
                    const next = await saveScannerSettings({
                      minLength: Math.max(1, parseInt(e.target.value) || 1)
                    });
                    setScannerSettings(next);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-ink-950 px-2.5 py-1.5 font-mono text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-scanner-debounce"
                  className="text-[11px] font-medium text-slate-400"
                >
                  {t('settings.scanner.debounceLabel')}
                </label>
                <input
                  id="settings-scanner-debounce"
                  type="number"
                  step={100}
                  min={0}
                  max={10000}
                  value={scannerSettings.debounceMs}
                  onChange={async (e) => {
                    const next = await saveScannerSettings({
                      debounceMs: Math.max(0, parseInt(e.target.value) || 0)
                    });
                    setScannerSettings(next);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-ink-950 px-2.5 py-1.5 font-mono text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-scanner-case"
                  className="text-[11px] font-medium text-slate-400"
                >
                  {t('settings.scanner.caseLabel')}
                </label>
                <select
                  id="settings-scanner-case"
                  value={scannerSettings.caseHandling}
                  onChange={async (e) => {
                    const next = await saveScannerSettings({
                      caseHandling: e.target.value as CaseHandling
                    });
                    setScannerSettings(next);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-ink-950 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="uppercase">{t('settings.scanner.caseUpper')}</option>
                  <option value="lowercase">{t('settings.scanner.caseLower')}</option>
                  <option value="preserve">{t('settings.scanner.casePreserve')}</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-slate-800/80">
              <Toggle
                checked={scannerSettings.stripNoise}
                onChange={async (v) => {
                  const next = await saveScannerSettings({ stripNoise: v });
                  setScannerSettings(next);
                }}
                label={t('settings.scanner.stripNoiseLabel')}
                hint={t('settings.scanner.stripNoiseHint')}
              />
            </div>
          </div>
        </Section>

        <Section
          icon={Volume2}
          title={t('settings.sound.title')}
          sub={t('settings.sound.sub')}
        >
          <Toggle
            checked={!beepsMuted}
            onChange={(next) => {
              setBeepsMuted(!next);
              setBeepsMutedState(!next);
            }}
            label={t('settings.sound.enableLabel')}
            hint={t('settings.sound.enableHint')}
          />
        </Section>

        <Section
          icon={Video}
          title={t('settings.recorder.title')}
          sub={t('settings.recorder.sub')}
        >
          <div className="space-y-4">
            <div>
              <label
                htmlFor="setting-target-size"
                className="block text-xs font-semibold text-slate-300"
              >
                {t('settings.recorder.targetSizeLabel')}
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="setting-target-size"
                  type="number"
                  min="5"
                  max="200"
                  value={targetSizeMB}
                  onChange={(e) => {
                    const val = Math.max(
                      1,
                      Number(e.target.value) || RECORDER_CONFIG.defaultTargetSizeMB
                    );
                    setTargetSizeMB(val);
                    void setSetting('target_video_size_mb', val);
                  }}
                  className="glass-soft h-9 w-28 px-3 font-mono text-sm text-white focus:outline-none"
                />
                <span className="text-xs text-slate-400">
                  {t('settings.recorder.targetSizeUnit')}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {t('settings.recorder.targetSizeHint')}
              </div>
            </div>

            <div>
              <label
                htmlFor="setting-max-duration"
                className="block text-xs font-semibold text-slate-300"
              >
                {t('settings.recorder.maxDurationLabel')}
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="setting-max-duration"
                  type="number"
                  min="1"
                  max="30"
                  value={Math.round(maxDurationSec / 60)}
                  onChange={(e) => {
                    const mins = Math.max(1, Number(e.target.value) || 5);
                    const secs = mins * 60;
                    setMaxDurationSec(secs);
                    void setSetting('max_recording_duration_sec', secs);
                  }}
                  className="glass-soft h-9 w-28 px-3 font-mono text-sm text-white focus:outline-none"
                />
                <span className="text-xs text-slate-400">
                  {t('settings.recorder.maxDurationUnit')}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {t('settings.recorder.maxDurationHint')}
              </div>
            </div>
          </div>
        </Section>

        <Section
          icon={Clock}
          title={t('settings.claimWindows.title')}
          sub={t('settings.claimWindows.sub')}
        >
          <div className="space-y-3">
            <div className="rounded-lg border border-line bg-ink-950/70 p-3 text-[11px] text-slate-400">
              {t('settings.claimWindows.note')}
            </div>

            <div className="space-y-2.5">
              {CLAIM_MARKETPLACES.map((m) => {
                const config = MARKETPLACE_CLAIM_WINDOWS[m];
                const customHours = customClaimWindows[m];
                const currentHours = customHours ?? config.hours;
                const isCustom = customHours !== undefined && customHours !== config.hours;
                const unverified = isClaimWindowUnverified(m);

                return (
                  <div
                    key={m}
                    className="glass-soft flex flex-col gap-2 rounded-lg p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">
                          {config.displayName}
                        </span>
                        {unverified && (
                          <Badge tone="warn" className="text-[11px]">
                            {UNVERIFIED_LABEL}
                          </Badge>
                        )}
                        {isCustom && (
                          <Badge tone="proof" className="text-[11px]">
                            {t('settings.claimWindows.customBadge')}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        {config.sourceUrl ? (
                          <a
                            href={config.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              const url = config.sourceUrl;
                              if (!url?.startsWith('https://')) return;
                              let reopened = false;
                              const allowed = guardOnlineAction(
                                { actionLabel: `${config.displayName} policy documentation` },
                                () => {
                                  if (reopened) {
                                    window.open(url, '_blank', 'noopener,noreferrer');
                                  }
                                }
                              );
                              reopened = true;
                              if (!allowed) {
                                e.preventDefault();
                              }
                            }}
                            className="inline-flex items-center gap-1 text-proof-300 hover:text-proof-200 hover:underline"
                          >
                            {t('settings.claimWindows.officialHelp')}{' '}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span>{t('settings.claimWindows.noOfficialLink')}</span>
                        )}
                        <span>
                          {t('settings.claimWindows.defaultHours', { hours: config.hours })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`setting-claim-window-${m.toLowerCase()}`}
                        className="sr-only"
                      >
                        {t('settings.claimWindows.hoursLabel', { name: config.displayName })}
                      </label>
                      <input
                        id={`setting-claim-window-${m.toLowerCase()}`}
                        type="number"
                        min="1"
                        max="2160"
                        value={currentHours}
                        onChange={(e) => handleClaimWindowChange(m, e.target.value)}
                        className="glass-soft h-8 w-20 px-2 font-mono text-xs text-white focus:outline-none"
                        aria-label={t('settings.claimWindows.hoursLabel', {
                          name: config.displayName
                        })}
                      />
                      <span className="font-mono text-xs text-slate-400">
                        {t('settings.claimWindows.hoursUnit')}
                      </span>
                      {isCustom && (
                        <Button
                          variant="ghost"
                          size="xs"
                          icon={RotateCcw}
                          onClick={() => handleResetSingleWindow(m)}
                          aria-label={t('settings.claimWindows.resetOneAria', {
                            name: config.displayName
                          })}
                          title={t('settings.claimWindows.resetOneTitle')}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" size="xs" icon={RotateCcw} onClick={handleResetAllWindows}>
                {t('settings.claimWindows.resetAll')}
              </Button>
            </div>
          </div>
        </Section>

        <StorageProtectionCard />

        <Section
          icon={Database}
          title={t('settings.data.title')}
          sub={t('settings.data.sub')}
        >
          <div className="mb-3 rounded-lg border border-warn-500/30 bg-warn-500/10 px-3 py-2 text-[11px] leading-relaxed text-warn-200">
            {t('settings.data.noVideoNote')}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={Download} onClick={() => void exportData()}>
              {t('settings.data.exportJson')}
            </Button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              aria-label={t('settings.data.restoreJson')}
              className="hidden"
              data-testid="restore-backup-input"
              onChange={(e) => void handleRestoreFileSelected(e.target.files?.[0] ?? null)}
            />
            <Button
              variant="outline"
              size="sm"
              icon={Upload}
              onClick={() => restoreInputRef.current?.click()}
              data-testid="restore-backup-btn"
            >
              {t('settings.data.restoreJson')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={RotateCcw}
              onClick={() => setResetModalOpen(true)}
              data-testid="reset-settings-defaults-btn"
            >
              {t('settings.reset.button')}
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={Trash2}
              onClick={() => {
                if (window.confirm(t('settings.data.wipeConfirm', { brand: BRAND.name }))) {
                  void db.delete().then(() => window.location.reload());
                }
              }}
            >
              {t('settings.data.wipeDb')}
            </Button>
          </div>
          {restorePreview && (
            <div
              className="mt-3 rounded-xl border border-proof-500/30 bg-ink-950/80 p-3.5"
              data-testid="restore-backup-preview"
            >
              <div className="text-xs font-semibold text-white">
                {t('settings.data.restorePreviewTitle', {
                  total: String(restorePreview.totalRecords)
                })}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[11px] text-slate-300 sm:grid-cols-3">
                {BACKUP_TABLE_NAMES.map((table) => (
                  <div
                    key={table}
                    className="flex items-center justify-between rounded bg-ink-900/80 px-2 py-1"
                  >
                    <span className="truncate text-slate-400">{table}</span>
                    <span className="ml-2 font-semibold text-proof-300">
                      {restorePreview.counts[table]}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={restoring}
                  onClick={() => void confirmRestoreMerge()}
                  data-testid="restore-backup-confirm"
                >
                  {t('settings.data.restoreConfirm')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={restoring}
                  onClick={() => setRestorePreview(null)}
                >
                  {t('settings.data.restoreCancel')}
                </Button>
              </div>
            </div>
          )}
          <div className="mt-3 text-[11px] text-slate-500">{t('settings.reset.hint')}</div>
          <div className="mt-1 text-[11px] text-slate-500">{t('settings.data.wipeHint')}</div>
        </Section>

        <Section
          icon={Sparkles}
          title={t('settings.tour.title')}
          sub={t('settings.tour.sub')}
        >
          <div className="glass-soft flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-300">{t('settings.tour.body')}</div>
              <div className="flex flex-wrap gap-2 sm:shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Sparkles}
                  onClick={() => {
                    window.dispatchEvent(new Event('cp-start-walkthrough'));
                  }}
                  data-testid="start-walkthrough-button"
                >
                  {t('settings.tour.startButton')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={RotateCcw}
                  onClick={() => {
                    window.dispatchEvent(new Event('cp-open-onboarding'));
                  }}
                  data-testid="reopen-onboarding-button"
                >
                  {t('settings.tour.restartButton')}
                </Button>
              </div>
            </div>
          </div>
        </Section>

        <Section
          icon={Activity}
          title={t('settings.telemetry.title')}
          sub={t('settings.telemetry.sub')}
        >
          <div className="space-y-4">
            <Toggle
              checked={telemetryEnabled}
              onChange={(enabled) => {
                setTelemetryEnabledState(enabled);
                void setTelemetryEnabled(enabled);
                toast.info(
                  enabled
                    ? t('settings.telemetry.enabledTitle')
                    : t('settings.telemetry.disabledTitle'),
                  enabled
                    ? t('settings.telemetry.enabledBody')
                    : t('settings.telemetry.disabledBody')
                );
              }}
              label={t('settings.telemetry.toggleLabel')}
              hint={t('settings.telemetry.toggleHint', { brand: BRAND.name })}
            />

            <div className="rounded-lg border border-line bg-ink-950/70 p-3.5 text-xs space-y-2.5">
              <div className="font-semibold text-slate-300">
                {t('settings.telemetry.collectedHeading')}
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-400 text-[11px] leading-relaxed">
                <li>
                  <strong className="text-slate-300">
                    {t('settings.telemetry.collectedMilestonesLabel')}
                  </strong>{' '}
                  {t('settings.telemetry.collectedMilestonesBody')}
                </li>
                <li>
                  <strong className="text-slate-300">
                    {t('settings.telemetry.collectedErrorsLabel')}
                  </strong>{' '}
                  {t('settings.telemetry.collectedErrorsBody')}
                </li>
              </ul>

              <div className="font-semibold text-slate-300 pt-1">
                {t('settings.telemetry.neverHeading')}
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-400 text-[11px] leading-relaxed">
                <li>{t('settings.telemetry.neverLabels')}</li>
                <li>{t('settings.telemetry.neverMedia')}</li>
                <li>{t('settings.telemetry.neverPii')}</li>
              </ul>
            </div>
          </div>
        </Section>

        <Section
          icon={ShieldCheck}
          title={t('settings.legal.title')}
          sub={t('settings.legal.sub')}
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                variant="secondary"
                size="sm"
                icon={ShieldCheck}
                onClick={() => navigateTo('privacy')}
                className="justify-start"
              >
                {t('settings.legal.privacy')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={FileText}
                onClick={() => navigateTo('terms')}
                className="justify-start"
              >
                {t('settings.legal.terms')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={RotateCcw}
                onClick={() => navigateTo('refund')}
                className="justify-start"
              >
                {t('settings.legal.refund')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={LifeBuoy}
                onClick={() => navigateTo('support')}
                className="justify-start"
              >
                {t('settings.legal.support')}
              </Button>
            </div>
            <div className="text-[11px] text-slate-500">{t('settings.legal.hint')}</div>
          </div>
        </Section>

        <Section
          icon={Info}
          title={t('settings.about.title')}
          sub={`${BRAND.legalName} v1.0.0`}
        >
          <div className="space-y-2 text-[11px] leading-relaxed text-slate-500">
            <div>{t('settings.about.summary')}</div>
            <div>
              {t('settings.about.installPrefix')}{' '}
              <span className="text-slate-400">
                {t('settings.about.installSteps', { brand: BRAND.name })}
              </span>{' '}
              {t('settings.about.installSuffix')}
            </div>
            <div className="flex items-center gap-1.5">
              <StatusDot tone="proof" /> {t('settings.about.storageLine')} ·{' '}
              {formatISTShort(Date.now())}
            </div>
            <Badge tone="proof">{t('settings.about.zeroServer')}</Badge>

            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                icon={LifeBuoy}
                onClick={() => void openProblemReport()}
                disabled={loadingReport}
                data-testid="send-problem-report-btn"
              >
                {t('settings.report.button')}
              </Button>
            </div>

            <details
              data-testid="settings-technical-diagnostics"
              className="mt-3 rounded-lg border border-line bg-ink-950/70 p-3 text-[11px] text-slate-400"
            >
              <summary className="cursor-pointer select-none font-semibold text-slate-300 hover:text-white">
                {t('settings.about.techDisclosure')}
              </summary>
              <div className="mt-2 space-y-2 leading-relaxed text-slate-500">
                <div>{t('settings.about.techStack')}</div>
                <div className="font-mono text-[11px]">
                  {t('settings.about.techPairingEnv', {
                    status: paired
                      ? t('settings.about.techPairingConfigured')
                      : t('settings.about.techPairingUnset')
                  })}
                </div>
              </div>
            </details>
          </div>
        </Section>
      </div>

      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-settings-modal-title"
          data-testid="reset-settings-modal"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={t('settings.reset.cancel')}
            onClick={() => !resettingSettings && setResetModalOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-warn-500/35 bg-ink-950 p-5 shadow-2xl">
            <h2
              id="reset-settings-modal-title"
              className="font-display text-base font-bold text-white"
            >
              {t('settings.reset.modalTitle')}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {t('settings.reset.modalDesc')}
            </p>
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="rounded-xl border border-warn-500/30 bg-warn-500/10 p-3">
                <div className="font-semibold text-warn-300">
                  {t('settings.reset.willResetHeading')}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {t('settings.reset.willResetBody')}
                </p>
              </div>
              <div className="rounded-xl border border-success-500/30 bg-success-500/10 p-3">
                <div className="font-semibold text-success-300">
                  {t('settings.reset.willKeepHeading')}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {t('settings.reset.willKeepBody')}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={resettingSettings}
                onClick={() => setResetModalOpen(false)}
              >
                {t('settings.reset.cancel')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={RotateCcw}
                disabled={resettingSettings}
                loading={resettingSettings}
                onClick={() => void confirmResetSettings()}
                data-testid="reset-settings-confirm-btn"
              >
                {t('settings.reset.confirm')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {problemReportText !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="problem-report-title"
          data-testid="problem-report-modal"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={t('settings.report.close')}
            onClick={() => setProblemReportText(null)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div
            ref={reportCloseRef}
            tabIndex={-1}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-proof-500/30 bg-ink-950 p-5 shadow-2xl focus:outline-none"
          >
            <h2 id="problem-report-title" className="font-display text-base font-bold text-white">
              {t('settings.report.modalTitle')}
            </h2>
            <p className="mt-1 text-xs text-slate-400">{t('settings.report.modalSub')}</p>
            <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-ink-900 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
              {problemReportText}
            </pre>
            <div className="mt-4 flex flex-wrap gap-2">
              {getSupportWhatsAppNumber() && (
                <a
                  href={`https://wa.me/${getSupportWhatsAppNumber()!.replace(/[^\d]/g, '')}?text=${encodeURIComponent(problemReportText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="problem-report-whatsapp"
                  onClick={(e) => {
                    const url = `https://wa.me/${getSupportWhatsAppNumber()!.replace(/[^\d]/g, '')}?text=${encodeURIComponent(problemReportText)}`;
                    let reopened = false;
                    const allowed = guardOnlineAction(
                      {
                        actionLabel: 'WhatsApp Problem Report',
                        fallbackAction: {
                          label: t('offline.copyInstead'),
                          onClick: () => {
                            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                              void navigator.clipboard.writeText(problemReportText).then(
                                () =>
                                  toast.success(
                                    t('offline.copyInstead'),
                                    'Diagnostic report copied to clipboard.'
                                  ),
                                () =>
                                  toast.warn(
                                    'Unable to auto-copy',
                                    'Please select and copy the diagnostic report shown on screen.'
                                  )
                              );
                            } else {
                              toast.warn(
                                'Unable to auto-copy',
                                'Please select and copy the diagnostic report shown on screen.'
                              );
                            }
                          }
                        }
                      },
                      () => {
                        if (reopened) {
                          window.open(url, '_blank', 'noopener,noreferrer');
                        }
                      }
                    );
                    reopened = true;
                    if (!allowed) {
                      e.preventDefault();
                    }
                  }}
                  className="inline-flex h-8 items-center justify-center rounded-lg bg-proof-500 px-3 text-xs font-semibold text-on-accent shadow-sm transition-colors hover:bg-proof-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-400"
                >
                  {t('settings.report.openWhatsApp')}
                </a>
              )}
              <a
                href={`mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(`${BRAND.name} Problem Report`)}&body=${encodeURIComponent(problemReportText)}`}
                data-testid="problem-report-email"
                className="inline-flex h-8 items-center justify-center rounded-lg border border-line-bright bg-ink-800 px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-ink-750 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-400"
              >
                {t('settings.report.openEmail')}
              </a>
              <Button variant="ghost" size="sm" onClick={() => setProblemReportText(null)}>
                {t('settings.report.close')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
