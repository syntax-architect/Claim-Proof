import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BRAND } from '../../config/brand';
import {
  Ban,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Flag,
  Flashlight,
  Grid3x3,
  Keyboard,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  Square,
  Usb,
  Video,
  Volume2,
  VolumeX,
  ZoomIn
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { m } from 'framer-motion';
import { db, getSetting } from '../../db/schema';
import {
  playFlagBeep,
  playSavedBeep,
  playScanBeep,
  playStartBeep,
  playErrorBeep
} from '../../lib/audioBeeps';
import {
  startCameraScanner,
  type CameraScannerHandle,
  type ScannerStatus
} from '../../lib/cameraScanner';
import { startHidListener } from '../../lib/hidScanner';
import {
  FREE_AWBS_PER_DAY,
  FREE_RETURN_TRIAL_LIMIT,
  addAwbsRecorded,
  checkRecordingQuota,
  checkReturnTrialQuota,
  consumeReturnTrial,
  getReturnTrialUsed
} from '../../lib/quota';
import { vaultSubPath } from '../../lib/vaultPaths';
import { buildClaimFromFlag } from '../../lib/claimRules';
import { formatRupees, cn } from '../../lib/utils';
import {
  FEATURE_LABELS,
  FEATURE_REQUIRED_PLAN,
  PLAN_DISPLAY_NAMES,
  getPlan
} from '../../config/plans';
import { RecordingPipeline, type CameraErrorType } from '../../services/recordingPipeline';
import { cacheRecordingMedia } from '../../services/mediaLibrary';
import { saveRecordingFiles } from '../../services/vaultWriter';
import {
  DEFAULT_ICE_SERVERS,
  isPhonePairingConfigured,
  pairingQrPayload,
  startPhonePairing,
  type PhonePairingSession
} from '../../services/phonePairing';
import { setupDataChannelReceiver } from '../../services/dataChannelTransfer';
import { FeatureLockedError, planHasFeature, useLicense } from '../../services/licenseService';
import { useOfflineAction } from '../../providers/OfflineActionProvider';
import { usePaywall } from '../../providers/PaywallProvider';
import { registerActiveRecording } from '../../services/recorderCrashGuard';
import { trackFirstRecordingSaved } from '../../services/telemetry';
import {
  checkLowDiskWarning,
  ensurePersistentStorageAfterFirstSave
} from '../../services/storageHealth';
import { RECORDER_CONFIG } from '../../config/recorderConfig';
import { getMarketplaceVideoLimitConfig, isMarketplaceVideoLimitVerified } from '../../config/marketplaceLimits';
import { isFeatureEnabled } from '../../config/featureFlags';
import { setRecordingActive } from '../../lib/motion';
import { parseCommandBarcode } from '../../lib/code128';
import { sealRecordingIntegrity } from '../../services/integrityService';
import {
  connectSerialScale,
  isWebSerialSupported,
  type ScaleConnectionHandle
} from '../../services/weighingScale';
import { addItemScan, compareSealIds } from '../../services/packingVerification';
import { formatParcelCallout, speakVoiceCallout } from '../../lib/voiceCallouts';
import { findCancelledAwb } from '../../services/cancellationWatchlist';
import { CommandBarcodesModal } from './CommandBarcodesModal';
import { CancellationWatchlistModal } from './CancellationWatchlistModal';
import { SixAngleCaptureModal } from './SixAngleCaptureModal';
import { RecordingStepsHud, RecordingTimerHud } from './RecordingTimerHud';
import { NoCameraBanner } from './NoCameraBanner';
import { ForensicsPanel } from './ForensicsPanel';
import { PhotoSlotsPanel } from './PhotoSlotsPanel';
import { RecentRecordingsPanel } from './RecentRecordingsPanel';
import { useI18n } from '../../lib/i18n';
import {
  AnimatedCheckDraw,
  Badge,
  Button,
  Card,
  Kbd,
  Modal,
  PageHeader,
  Toggle,
  notifyToast,
  useToast
} from '../ui';
import type {
  ChecklistResultRow,
  CourierPartner,
  FlagReason,
  ItemScanEntry,
  Marketplace,
  RecordingMeta,
  RecordingType
} from '../../types';
import { ReturnChecklistOverlay, type StepTickState } from './ReturnChecklistOverlay';
import { getChecklistProfile, type ReturnCondition } from '../../config/evidenceChecklists';

interface Parcel {
  awb: string;
  orderId: string;
  sku: string;
  size: string;
  qty: number;
  courier: CourierPartner;
  marketplace: Marketplace;
  matched: boolean;
}

const FLAG_REASONS: FlagReason[] = [
  'Damaged',
  'Used/Worn',
  'Wrong/Swapped item',
  'Missing item',
  'Empty package',
  'Other'
];

type Stage = 'idle' | 'recording' | 'saving';

interface CameraDiagnosticProps {
  errorType: CameraErrorType;
  onRetry: () => void;
}

function CameraDiagnostic({ errorType, onRetry }: CameraDiagnosticProps) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  if (!errorType) return null;

  const configs: Record<
    NonNullable<CameraErrorType>,
    {
      title: string;
      message: string;
      retryLabel: string;
      steps: { label: string; text: string }[];
    }
  > = {
    permission_denied: {
      title: 'Camera Permission Denied',
      message: `Google Chrome or Windows is blocking camera access. ${BRAND.name} requires camera permissions to record live proof videos.`,
      retryLabel: 'Retry Camera Access',
      steps: [
        {
          label: 'Chrome address bar',
          text: 'Click the site settings icon (tune/sliders or lock icon) on the left side of the address bar.'
        },
        {
          label: 'Allow Camera',
          text: 'Find "Camera" in the permissions list and switch it from Block to Allow.'
        },
        {
          label: 'Windows Privacy settings',
          text: 'Press Win + I to open Windows Settings → Privacy & security → Camera. Make sure both "Camera access" and "Let desktop apps access your camera" are turned On.'
        },
        {
          label: 'Retry',
          text: 'Click "Retry Camera Access" below or press Ctrl + R to refresh.'
        }
      ]
    },
    not_found: {
      title: 'No Camera Detected',
      message: `Windows and Google Chrome cannot detect a connected webcam. ${BRAND.name} has loaded the synthetic demo scene so you can test all features.`,
      retryLabel: 'Retry Camera',
      steps: [
        {
          label: 'Check USB cable',
          text: 'Unplug and firmly replug your webcam directly into a USB port on your PC (avoid unpowered USB hubs).'
        },
        {
          label: 'Open privacy shutter',
          text: 'If using a laptop webcam, check for a physical slide cover over the camera lens and slide it open.'
        },
        {
          label: 'Check keyboard hotkey',
          text: 'Some keyboards have a camera hotkey (e.g. Fn + F6 or Fn + F10) to enable/disable the camera.'
        },
        {
          label: 'Verify in Windows Settings',
          text: 'Press Win + I to open Windows Settings → Bluetooth & devices → Cameras, and confirm Windows recognizes your webcam.'
        }
      ]
    },
    in_use: {
      title: 'Camera Is in Use by Another Application',
      message:
        'Another app or browser tab has locked your webcam. Windows allows only one application to stream video from a webcam at a time.',
      retryLabel: 'Retry Camera Access',
      steps: [
        {
          label: 'Close video apps',
          text: 'Check your taskbar and system tray for Zoom, Microsoft Teams, Google Meet, Skype, OBS Studio, WhatsApp, or the Windows Camera app, and close them.'
        },
        {
          label: 'Close other Chrome tabs',
          text: 'Check your other open browser tabs and close any that may be using the camera.'
        },
        {
          label: 'End background tasks',
          text: 'If the camera LED remains lit, press Ctrl + Shift + Esc to open Windows Task Manager, find background video apps, and end them.'
        },
        {
          label: 'Retry',
          text: 'Click "Retry Camera Access" once other video applications are closed.'
        }
      ]
    },
    device_unplugged: {
      title: 'Camera Was Disconnected',
      message:
        'The webcam USB cable was disconnected or the signal was lost. Any footage recorded before the disconnect was safely saved to your vault.',
      retryLabel: 'Reconnect Camera',
      steps: [
        {
          label: 'Inspect cable',
          text: 'Check if the camera USB cable was knocked or pulled loose from your computer.'
        },
        {
          label: 'Try a different USB port',
          text: 'Unplug the USB cable, wait 3 seconds, and firmly insert it into another USB 3.0 port directly on your PC.'
        },
        {
          label: 'Listen for Windows chime',
          text: 'Wait until you hear the Windows USB connection sound confirming the camera is re-detected.'
        },
        {
          label: 'Reconnect',
          text: 'Click "Reconnect Camera" below to restore your live camera feed.'
        }
      ]
    },
    unknown: {
      title: 'Camera Error',
      message: 'Could not initialize video feed from webcam. Switched to demo packing scene.',
      retryLabel: 'Retry Camera Access',
      steps: [
        {
          label: 'Check connections',
          text: 'Ensure your camera is plugged in and recognized in Windows Settings.'
        },
        {
          label: 'Restart browser',
          text: 'Close and reopen Google Chrome if the issue persists.'
        }
      ]
    }
  };

  const current = configs[errorType];
  if (!current) return null;

  const bannerMessage =
    errorType === 'not_found'
      ? t('recorder.camera.noWebcamBanner')
      : current.title;

  return (
    <div
      data-testid="camera-diagnostic-banner"
      className="rounded-xl border border-warn-500/40 bg-warn-500/10 px-4 py-2.5 text-xs text-warn-300"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <CameraOff className="h-4 w-4 shrink-0 text-warn-400" />
          <span className="font-medium leading-snug">{bannerMessage}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="xs"
            icon={Camera}
            onClick={onRetry}
          >
            {current.retryLabel}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            iconRight={expanded ? ChevronUp : ChevronDown}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            data-testid="camera-fix-steps-toggle"
          >
            {expanded ? t('recorder.camera.hideStepsToggle') : t('recorder.camera.fixStepsToggle')}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 rounded-lg border border-line bg-ink-950/90 p-3.5 text-left">
          <p className="mb-2 text-xs leading-relaxed text-slate-300">{current.message}</p>
          <div className="text-[11px] font-semibold tracking-normal text-slate-400">
            {t('recorder.camera.stepsHeading')}
          </div>
          <ol className="mt-2 space-y-1.5 text-xs text-slate-300">
            {current.steps.map((s, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-bold text-proof-300">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">
                  <strong className="text-white">{s.label}:</strong> {s.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function VideoRecorderStation({ className }: { className?: string }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const { openPaywall } = usePaywall();
  const { guardOnlineAction } = useOfflineAction();
  const license = useLicense();
  const returnTrialUsed = useLiveQuery(() => getReturnTrialUsed(), [], 0) ?? 0;
  const freeReturnsLeft = Math.max(0, FREE_RETURN_TRIAL_LIMIT - returnTrialUsed);
  const canUseReturnMode = planHasFeature(license.plan, 'claimRadar') || freeReturnsLeft > 0;

  const [stage, setStage] = useState<Stage>('idle');
  const [mode, setMode] = useState<'camera' | 'demo' | null>(null);
  const [cameraError, setCameraError] = useState<CameraErrorType>(null);
  const [_cameraBlocked, setCameraBlocked] = useState(false);
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null);
  const [photos, setPhotos] = useState<(string | null)[]>([null, null, null, null]);
  const [flagged, setFlagged] = useState(false);
  const [returnMode, setReturnMode] = useState(false);
  const [stepTicks, setStepTicks] = useState<Record<string, StepTickState>>({});
  const [selectedCondition, setSelectedCondition] = useState<ReturnCondition | null>(null);
  const [linkedDispatch, setLinkedDispatch] = useState<RecordingMeta | null>(null);
  const [showConditionRequiredWarning, setShowConditionRequiredWarning] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [scanner, setScanner] = useState<{ status: ScannerStatus; detail?: string }>({
    status: 'idle'
  });
  const [pairing, setPairing] = useState<{ code: string; qr: string | null } | null>(null);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairedPhone, setPairedPhone] = useState<{ deviceId: string } | null>(null);
  const [phoneTransferProgress, setPhoneTransferProgress] = useState<number | null>(null);
  const [_phoneStream, setPhoneStream] = useState<MediaStream | null>(null);
  const [scanFlash, setScanFlash] = useState(false);
  const [invalidScanFlash, setInvalidScanFlash] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(
    null
  );
  const [zoomValue, setZoomValue] = useState(1);

  useEffect(() => {
    setRecordingActive(stage === 'recording');
    return () => setRecordingActive(false);
  }, [stage]);

  const [targetSizeMB, setTargetSizeMB] = useState(RECORDER_CONFIG.defaultTargetSizeMB);
  const [maxDurationSec, setMaxDurationSec] = useState(RECORDER_CONFIG.defaultMaxDurationSec);
  const [commandSheetOpen, setCommandSheetOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [sixAngleOpen, setSixAngleOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('saboot_voice_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [cancelledAlert, setCancelledAlert] = useState<{ awb: string; reason: string } | null>(null);
  const voiceEnabledRef = useRef(true);
  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    try {
      localStorage.setItem('saboot_voice_enabled', String(voiceEnabled));
    } catch {
      /* ignore storage errors */
    }
  }, [voiceEnabled]);
  useEffect(() => {
    const onSettingsReset = () => {
      setVoiceEnabled(true);
      setPrimaryCamId('');
    };
    window.addEventListener('cp-settings-reset', onSettingsReset);
    return () => window.removeEventListener('cp-settings-reset', onSettingsReset);
  }, []);
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [primaryCamId, setPrimaryCamId] = useState<string>(() => {
    try {
      return localStorage.getItem('saboot_primary_camera_id') ?? '';
    } catch {
      return '';
    }
  });
  const primaryCamIdRef = useRef(primaryCamId);
  primaryCamIdRef.current = primaryCamId;
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [secondaryCamId, setSecondaryCamId] = useState<string>('');
  const [pipActive, setPipActive] = useState(false);

  // Phase 2 Capture Detail Controls (Weight Scale, Security Seal, Item/IMEI Scans, Active Operator)
  const rawOperators = useLiveQuery(() => db.operators.toArray(), [], []);
  const operators = useMemo(
    () => (Array.isArray(rawOperators) ? rawOperators : []),
    [rawOperators]
  );
  const [weightGrams, setWeightGrams] = useState<string>('');
  const [scaleHandle, setScaleHandle] = useState<ScaleConnectionHandle | null>(null);
  const [sealId, setSealId] = useState<string>('');
  const [itemScanInput, setItemScanInput] = useState<string>('');
  const [itemScans, setItemScans] = useState<ItemScanEntry[]>([]);
  const [activeOperatorId, setActiveOperatorId] = useState<number | ''>('');

  const weightGramsRef = useRef<number | undefined>(undefined);
  const sealIdRef = useRef<string>('');
  const itemScansRef = useRef<ItemScanEntry[]>([]);
  const activeOperatorRef = useRef<{ id?: number; name?: string }>({});

  useEffect(() => {
    const parsed = Number(weightGrams);
    const val = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
    weightGramsRef.current = val;
    pipelineRef.current?.updateOverlayMeta({ weightGrams: val });
  }, [weightGrams]);

  useEffect(() => {
    const clean = sealId.trim().toUpperCase();
    sealIdRef.current = clean;
    pipelineRef.current?.updateOverlayMeta({ sealId: clean || undefined });
  }, [sealId]);

  useEffect(() => {
    itemScansRef.current = itemScans;
  }, [itemScans]);

  useEffect(() => {
    const found = operators.find((o) => o.id === activeOperatorId);
    activeOperatorRef.current = found ? { id: found.id, name: found.name } : {};
  }, [activeOperatorId, operators]);

  useEffect(() => {
    return () => {
      void scaleHandle?.disconnect();
    };
  }, [scaleHandle]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sinkRef = useRef<HTMLInputElement>(null);
  const pipelineRef = useRef<RecordingPipeline | null>(null);
  const scannerRef = useRef<CameraScannerHandle | null>(null);
  const pairingRef = useRef<PhonePairingSession | null>(null);
  const peerConnRef = useRef<RTCPeerConnection | null>(null);
  const phoneVideoRef = useRef<HTMLVideoElement | null>(null);

  /* Live state mirrors so window-level handlers never see stale closures. */
  const stageRef = useRef<Stage>('idle');
  const parcelRef = useRef<Parcel | null>(null);
  const flaggedRef = useRef(false);
  const returnModeRef = useRef(false);
  const stepTicksRef = useRef<Record<string, StepTickState>>({});
  const selectedConditionRef = useRef<ReturnCondition | null>(null);
  const linkedDispatchRef = useRef<RecordingMeta | null>(null);
  const reasonRef = useRef<FlagReason | null>(null);
  const licenseRef = useRef(license);
  const seqRef = useRef(0);
  const unregisterCrashGuardRef = useRef<(() => void) | null>(null);
  const emergencySaveRef = useRef<((reason?: unknown) => Promise<void>) | null>(null);
  const stopAndPersistRef = useRef<(() => Promise<void>) | null>(null);
  const pendingChainRef = useRef<string | null>(null);
  const isChainingRef = useRef(false);
  const startingRef = useRef(false);
  const scanFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invalidScanFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedRef = useRef(0);
  licenseRef.current = license;
  stageRef.current = stage;
  returnModeRef.current = returnMode;
  stepTicksRef.current = stepTicks;
  selectedConditionRef.current = selectedCondition;
  linkedDispatchRef.current = linkedDispatch;

  const triggerScanFlash = useCallback((ms = 280) => {
    setScanFlash(true);
    if (scanFlashTimerRef.current) clearTimeout(scanFlashTimerRef.current);
    scanFlashTimerRef.current = setTimeout(() => {
      scanFlashTimerRef.current = null;
      setScanFlash(false);
    }, ms);
  }, []);

  const triggerInvalidScanFlash = useCallback((ms = 400) => {
    setInvalidScanFlash(true);
    if (invalidScanFlashTimerRef.current) clearTimeout(invalidScanFlashTimerRef.current);
    invalidScanFlashTimerRef.current = setTimeout(() => {
      invalidScanFlashTimerRef.current = null;
      setInvalidScanFlash(false);
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (scanFlashTimerRef.current) clearTimeout(scanFlashTimerRef.current);
      if (invalidScanFlashTimerRef.current) clearTimeout(invalidScanFlashTimerRef.current);
    };
  }, []);

  const handleToggleStep = useCallback((stepId: string) => {
    setStepTicks((prev) => {
      const current = prev[stepId]?.completed ?? false;
      const next = !current;
      const updated: Record<string, StepTickState> = {
        ...prev,
        [stepId]: {
          completed: next,
          completedAtOffsetSec: next ? elapsedRef.current : undefined
        }
      };
      stepTicksRef.current = updated;
      return updated;
    });
  }, []);

  const handleSelectCondition = useCallback((cond: ReturnCondition) => {
    setSelectedCondition(cond);
    selectedConditionRef.current = cond;
    setShowConditionRequiredWarning(false);
    if (cond !== 'good') {
      flaggedRef.current = true;
      setFlagged(true);
      const reasonMap: Record<ReturnCondition, FlagReason> = {
        good: 'Other',
        wrong_item: 'Wrong/Swapped item',
        damaged: 'Damaged',
        empty: 'Empty package',
        used_worn: 'Used/Worn'
      };
      reasonRef.current = reasonMap[cond];
    } else {
      flaggedRef.current = false;
      setFlagged(false);
      reasonRef.current = null;
    }
  }, []);

  const canCollage = planHasFeature(license.plan, 'collage');
  const canDualCam = planHasFeature(license.plan, 'dualCameraPip');
  const canCommandBarcodes = planHasFeature(license.plan, 'commandBarcodes');
  const canVoice = planHasFeature(license.plan, 'voiceCallouts');
  const canCancelWatch = planHasFeature(license.plan, 'cancellationWatchlist');
  const canSixAngle = planHasFeature(license.plan, 'sixAngleCapture');
  const canPhoneCompanion = planHasFeature(license.plan, 'phoneCompanion');

  const openFeaturePaywall = useCallback(
    (
      feat:
        | 'dualCameraPip'
        | 'commandBarcodes'
        | 'voiceCallouts'
        | 'cancellationWatchlist'
        | 'sixAngleCapture'
        | 'phoneCompanion'
        | 'weighingScale'
    ) => {
      const reqPlan = FEATURE_REQUIRED_PLAN[feat];
      openPaywall({
        plan: reqPlan,
        reason: t('tier.lockedFeatureReason', {
          feature: FEATURE_LABELS[feat],
          plan: PLAN_DISPLAY_NAMES[reqPlan]
        }),
        scope: feat === 'sixAngleCapture' ? 'claimRadar' : 'recordings'
      });
    },
    [openPaywall, t]
  );

  const recent = useLiveQuery(
    () => db.recordings.orderBy('startedAt').reverse().limit(6).toArray(),
    []
  );

  useEffect(() => {
    void getSetting('target_video_size_mb', RECORDER_CONFIG.defaultTargetSizeMB).then(
      setTargetSizeMB
    );
    void getSetting('max_recording_duration_sec', RECORDER_CONFIG.defaultMaxDurationSec).then(
      setMaxDurationSec
    );
    sinkRef.current?.focus();
  }, []);

  /* ── the state machine ─────────────────────────────────────────────── */

  const startRecordingFor = useCallback(
    async (code: string) => {
      const pipeline = pipelineRef.current;
      if (!pipeline || stageRef.current === 'saving' || startingRef.current || pipeline.recording) {
        return;
      }
      startingRef.current = true;
      try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!pipeline.bound && video && canvas) {
        const bound = await pipeline.bind(video, canvas, primaryCamIdRef.current || undefined);
        setMode(bound);
      }
      const quota = await checkRecordingQuota();
      if (!quota.allowed) {
        playErrorBeep();
        toast.error(
          'Daily free recording limit reached',
          `${FREE_AWBS_PER_DAY} AWB videos per day on Free — go unlimited from ${formatRupees(getPlan('starter')?.monthlyPrice ?? 349)}/mo.`
        );
        openPaywall({
          scope: 'recordings',
          reason: `Free plan allows ${FREE_AWBS_PER_DAY} recorded AWBs per day`
        });
        return;
      }
      if (returnModeRef.current && licenseRef.current.plan === 'free') {
        const retQuota = await checkReturnTrialQuota();
        if (!retQuota.allowed) {
          playErrorBeep();
          toast.warn(t('recorder.returnTrial.usedTitle'), t('recorder.returnTrial.usedBody'));
          openPaywall({
            scope: 'claimRadar',
            plan: 'claimradar',
            reason: t('recorder.returnTrial.usedBody')
          });
          return;
        }
      }
      const order = await db.orders.where('awb').equals(code).first();
      const nextParcel: Parcel = order
        ? {
            awb: order.awb,
            orderId: order.orderId,
            sku: order.sku,
            size: order.size,
            qty: order.qty,
            courier: order.courier,
            marketplace: order.marketplace,
            matched: true
          }
        : {
            awb: code,
            orderId: 'UNKNOWN',
            sku: 'UNKNOWN',
            size: '',
            qty: 1,
            courier: 'Unknown',
            marketplace: 'Unknown',
            matched: false
          };

      seqRef.current += 1;
      parcelRef.current = nextParcel;
      flaggedRef.current = false;
      reasonRef.current = null;
      setParcel(nextParcel);
      setPhotos([null, null, null, null]);
      setRecordingStartedAt(null);
      elapsedRef.current = 0;
      setFlagged(false);

      if (returnModeRef.current) {
        const linked = await db.recordings
          .where('awb')
          .equals(code)
          .filter((r) => r.type === 'dispatch')
          .first();
        setLinkedDispatch(linked ?? null);

        const priorReturns = await db.returnVideos.where('awb').equals(code).count();
        if (priorReturns > 0) {
          toast.info(
            'Prior return video exists',
            `Recording Take #${priorReturns + 1} for returned AWB ${code}.`
          );
        }

        setStepTicks({});
        stepTicksRef.current = {};
        setSelectedCondition(null);
        selectedConditionRef.current = null;
        setShowConditionRequiredWarning(false);
      } else {
        setLinkedDispatch(null);
      }

      playStartBeep();

      if (pipeline.isWebM) {
        toast.info(
          'Using WebM video format',
          'MP4 recording is not natively supported in this browser. Timestamped WebM video will be produced.'
        );
      }

      try {
        const disk = await checkLowDiskWarning();
        if (disk.lowDisk) {
          toast.warn(t('recorder.lowDisk.title'), t('recorder.lowDisk.body'));
        }
      } catch {
        /* non-blocking storage check */
      }

      pipeline.startRecording(
        {
          awb: nextParcel.awb,
          orderId: nextParcel.orderId,
          sku: nextParcel.sku,
          qty: nextParcel.qty,
          courier: nextParcel.courier,
          type: returnModeRef.current ? 'return' : 'dispatch',
          freeTier: licenseRef.current.plan === 'free',
          weightGrams: weightGramsRef.current,
          sealId: sealIdRef.current || undefined
        },
        {
          onPhotoTaken: (index, dataUrl) =>
            setPhotos((prev) => prev.map((p, i) => (i === index ? dataUrl : p))),
          onElapsed: (sec) => {
            elapsedRef.current = sec;
          },
          onMaxDurationReached: () => {
            playFlagBeep();
            toast.warn(
              'Maximum recording duration reached',
              `Recording reached the safeguard limit (${Math.floor(maxDurationSec / 60)} min). Video automatically stopped to prevent oversized files.`
            );
            void stopAndPersistRef.current?.();
          },
          onCameraDisconnected: () => {
            playErrorBeep();
            toast.error(
              'Camera disconnected mid-recording',
              'The camera was unplugged or lost signal. Saving in-progress footage safely to your vault.'
            );
            setCameraError('device_unplugged');
            setMode('demo');
            setStage('saving');
            void Promise.resolve(emergencySaveRef.current?.('camera_disconnected')).finally(() => {
              setStage('idle');
              setRecordingStartedAt(null);
              setParcel(null);
            });
          }
        },
        { maxDurationSec }
      );
      if (unregisterCrashGuardRef.current) {
        unregisterCrashGuardRef.current();
      }
      unregisterCrashGuardRef.current = registerActiveRecording((r) => {
        if (emergencySaveRef.current) {
          void emergencySaveRef.current(r);
        }
      });
      setStage('recording');
      setRecordingStartedAt(Date.now());
      if (licenseRef.current.plan === 'free') {
        await addAwbsRecorded();
      }
      } finally {
        startingRef.current = false;
      }
    },
    [maxDurationSec, openPaywall, toast, t]
  );

  const emergencySave = useCallback(
    async (reasonForCrash?: unknown) => {
      const pipeline = pipelineRef.current;
      if (!pipeline || !pipeline.recording) return;

      if (unregisterCrashGuardRef.current) {
        unregisterCrashGuardRef.current();
        unregisterCrashGuardRef.current = null;
      }

      const savedParcel = parcelRef.current;
      const type: RecordingType = returnModeRef.current ? 'return' : 'dispatch';
      const wasFlagged = flaggedRef.current;
      const reason = reasonRef.current;

      try {
        const result = await pipeline.stopRecording();
        if (!result) return;

        const p = savedParcel ?? {
          awb: 'UNKNOWN',
          orderId: 'UNKNOWN',
          sku: 'UNKNOWN',
          size: '',
          qty: 1,
          courier: 'Unknown' as CourierPartner,
          marketplace: 'Unknown' as Marketplace,
          matched: false
        };

        const startedAt = pipeline.recordingSince ?? Date.now() - result.durationSec * 1000;
        let integrityFields: { sha256?: string; prevHash?: string; hashChainedAt?: number } = {};
        if (
          isFeatureEnabled('sha256HashChain') &&
          planHasFeature(licenseRef.current.plan, 'sha256HashChain')
        ) {
          try {
            const sealed = await sealRecordingIntegrity(result.videoBlob, {
              awb: p.awb,
              orderId: p.orderId,
              sku: p.sku,
              type,
              startedAt,
              durationSec: result.durationSec,
              videoMime: result.videoMime,
              dualCamera: result.dualCamera
            });
            integrityFields = {
              sha256: sealed.sha256,
              prevHash: sealed.prevHash,
              hashChainedAt: sealed.hashChainedAt
            };
          } catch {
            /* preserve recording save even if hashing unavailable */
          }
        }
        const id = await db.recordings.add({
          awb: p.awb,
          orderId: p.orderId,
          sku: p.sku,
          size: p.size,
          qty: p.qty,
          courier: p.courier,
          marketplace: p.marketplace,
          type,
          startedAt,
          endedAt: Date.now(),
          durationSec: result.durationSec,
          videoMime: result.videoMime,
          videoBytes: result.videoBlob.size,
          photoBytes: result.photoCollage?.size ?? 0,
          photoCollage: canCollage && result.photoCollage !== null,
          vaultPath: vaultSubPath(type, startedAt, p.awb),
          demo: pipeline.bound === 'demo',
          flagged: wasFlagged,
          dualCamera: Boolean(result.dualCamera),
          weightGrams: weightGramsRef.current,
          sealId: sealIdRef.current || undefined,
          itemScans: itemScansRef.current.length > 0 ? itemScansRef.current : undefined,
          operatorId: activeOperatorRef.current.id,
          operatorName: activeOperatorRef.current.name,
          supervisorStatus: 'pending',
          ...integrityFields
        });

        await cacheRecordingMedia(id, result.videoBlob, canCollage ? result.photoCollage : null);
        const save = await saveRecordingFiles({
          awb: p.awb,
          type,
          startedAt,
          video: result.videoBlob,
          videoMime: result.videoMime,
          photo: canCollage ? result.photoCollage : null
        });
        await db.recordings.update(id, { vaultPath: save.vaultPath });
        void trackFirstRecordingSaved();
      void ensurePersistentStorageAfterFirstSave();

        if (type === 'return') {
          const profile = getChecklistProfile(p.marketplace);
          const completedCount = profile.steps.filter(
            (s) => stepTicksRef.current[s.id]?.completed
          ).length;

          const returnVideoId = await db.returnVideos.add({
            awb: p.awb,
            orderId: p.orderId,
            sku: p.sku,
            size: p.size,
            qty: p.qty,
            courier: p.courier,
            marketplace: p.marketplace,
            condition: selectedConditionRef.current ?? 'damaged',
            startedAt,
            endedAt: Date.now(),
            durationSec: result.durationSec,
            videoMime: result.videoMime,
            videoBytes: result.videoBlob.size,
            vaultPath: save.vaultPath,
            linkedDispatchRecordingId: linkedDispatchRef.current?.id,
            partial: true,
            checklistCompletedCount: completedCount,
            checklistTotalCount: profile.steps.length,
            demo: pipeline.bound === 'demo',
            sha256: integrityFields.sha256,
            prevHash: integrityFields.prevHash,
            weightGrams: weightGramsRef.current,
            returnSealId: sealIdRef.current || undefined,
            sealMatchStatus: compareSealIds(linkedDispatchRef.current?.sealId, sealIdRef.current)
          });

          const checklistRows: ChecklistResultRow[] = profile.steps.map((step) => {
            const tick = stepTicksRef.current[step.id];
            return {
              returnVideoId,
              awb: p.awb,
              stepId: step.id,
              stepOrder: step.order,
              title: step.title,
              completed: tick?.completed ?? false,
              completedAtOffsetSec: tick?.completedAtOffsetSec,
              timestamp: Date.now()
            };
          });
          await db.checklistResults.bulkAdd(checklistRows);
          if (licenseRef.current.plan === 'free') {
            await consumeReturnTrial();
          }
        }

        if (wasFlagged && type === 'return') {
          await db.claims.add(
            buildClaimFromFlag({
              awb: p.awb,
              orderId: p.orderId,
              sku: p.sku,
              qty: p.qty,
              courier: p.courier,
              marketplace: p.marketplace,
              reason: reason ?? 'Damaged',
              recordingId: id,
              returnScanAt: Date.now()
            })
          );
        }

        if (save.errorReason === 'permission_revoked') {
          notifyToast({
            tone: 'warn',
            title: 'Vault permission revoked',
            message: 'Saved via Downloads fallback. Please reconnect your vault folder in Settings.'
          });
        } else if (save.errorReason === 'disk_full') {
          notifyToast({
            tone: 'error',
            title: 'Disk full or quota exceeded',
            message: 'Unable to write directly to disk. Saved via Downloads. Free up disk space.'
          });
        } else {
          notifyToast({
            tone: 'success',
            title: 'Emergency recording saved',
            message: `In-progress recording for ${p.awb} was safely preserved on your computer.`
          });
        }
      } catch (e) {
        console.error('[VideoRecorderStation] Emergency save failed:', e, reasonForCrash);
      }
    },
    [canCollage]
  );

  useEffect(() => {
    emergencySaveRef.current = emergencySave;
  }, [emergencySave]);

  const stopAndPersist = useCallback(async () => {
    if (unregisterCrashGuardRef.current) {
      unregisterCrashGuardRef.current();
      unregisterCrashGuardRef.current = null;
    }
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const seq = ++seqRef.current;
    const savedParcel = parcelRef.current;
    const type: RecordingType = returnModeRef.current ? 'return' : 'dispatch';
    const wasFlagged = flaggedRef.current;
    const reason = reasonRef.current;
    setStage('saving');
    setRecordingStartedAt(null);

    const result = await pipeline.stopRecording();
    if (!result) {
      if (seqRef.current === seq) {
        setStage('idle');
        setParcel(null);
      }
      return;
    }
    const p = savedParcel ?? {
      awb: 'UNKNOWN',
      orderId: 'UNKNOWN',
      sku: 'UNKNOWN',
      size: '',
      qty: 1,
      courier: 'Unknown' as CourierPartner,
      marketplace: 'Unknown' as Marketplace,
      matched: false
    };
    try {
      const startedAt = pipeline.recordingSince ?? Date.now() - result.durationSec * 1000;
      let integrityFields: { sha256?: string; prevHash?: string; hashChainedAt?: number } = {};
      if (
        isFeatureEnabled('sha256HashChain') &&
        planHasFeature(licenseRef.current.plan, 'sha256HashChain')
      ) {
        try {
          const sealed = await sealRecordingIntegrity(result.videoBlob, {
            awb: p.awb,
            orderId: p.orderId,
            sku: p.sku,
            type,
            startedAt,
            durationSec: result.durationSec,
            videoMime: result.videoMime,
            dualCamera: result.dualCamera
          });
          integrityFields = {
            sha256: sealed.sha256,
            prevHash: sealed.prevHash,
            hashChainedAt: sealed.hashChainedAt
          };
        } catch {
          /* preserve recording save even if hashing unavailable */
        }
      }
      const takeIndex =
        type === 'return'
          ? (await db.recordings
              .where('awb')
              .equals(p.awb)
              .filter((r) => r.type === 'return')
              .count()) + 1
          : undefined;
      const id = await db.recordings.add({
        awb: p.awb,
        orderId: p.orderId,
        sku: p.sku,
        size: p.size,
        qty: p.qty,
        courier: p.courier,
        marketplace: p.marketplace,
        type,
        startedAt,
        endedAt: Date.now(),
        durationSec: result.durationSec,
        videoMime: result.videoMime,
        videoBytes: result.videoBlob.size,
        photoBytes: result.photoCollage?.size ?? 0,
        photoCollage: canCollage && result.photoCollage !== null,
        vaultPath: vaultSubPath(type, startedAt, p.awb),
        takeIndex,
        demo: pipeline.bound === 'demo',
        flagged: wasFlagged,
        dualCamera: Boolean(result.dualCamera),
        weightGrams: weightGramsRef.current,
        sealId: sealIdRef.current || undefined,
        itemScans: itemScansRef.current.length > 0 ? itemScansRef.current : undefined,
        operatorId: activeOperatorRef.current.id,
        operatorName: activeOperatorRef.current.name,
        supervisorStatus: 'pending',
        ...integrityFields
      });
      await cacheRecordingMedia(id, result.videoBlob, canCollage ? result.photoCollage : null);
      const save = await saveRecordingFiles({
        awb: p.awb,
        type,
        startedAt,
        video: result.videoBlob,
        videoMime: result.videoMime,
        photo: canCollage ? result.photoCollage : null,
        takeIndex
      });
      await db.recordings.update(id, { vaultPath: save.vaultPath });
      try {
        sessionStorage.setItem('cp_last_saved_id', String(id));
      } catch {
        /* storage may be restricted */
      }
      void trackFirstRecordingSaved();
      void ensurePersistentStorageAfterFirstSave();

      if (type === 'return') {
        const profile = getChecklistProfile(p.marketplace);
        const completedCount = profile.steps.filter(
          (s) => stepTicksRef.current[s.id]?.completed
        ).length;

        const returnVideoId = await db.returnVideos.add({
          awb: p.awb,
          orderId: p.orderId,
          sku: p.sku,
          size: p.size,
          qty: p.qty,
          courier: p.courier,
          marketplace: p.marketplace,
          condition: selectedConditionRef.current ?? 'good',
          startedAt,
          endedAt: Date.now(),
          durationSec: result.durationSec,
          videoMime: result.videoMime,
          videoBytes: result.videoBlob.size,
          vaultPath: save.vaultPath,
          linkedDispatchRecordingId: linkedDispatchRef.current?.id,
          partial: false,
          checklistCompletedCount: completedCount,
          checklistTotalCount: profile.steps.length,
          demo: pipeline.bound === 'demo',
          sha256: integrityFields.sha256,
          prevHash: integrityFields.prevHash,
          weightGrams: weightGramsRef.current,
          returnSealId: sealIdRef.current || undefined,
          sealMatchStatus: compareSealIds(linkedDispatchRef.current?.sealId, sealIdRef.current)
        });

        const checklistRows: ChecklistResultRow[] = profile.steps.map((step) => {
          const tick = stepTicksRef.current[step.id];
          return {
            returnVideoId,
            awb: p.awb,
            stepId: step.id,
            stepOrder: step.order,
            title: step.title,
            completed: tick?.completed ?? false,
            completedAtOffsetSec: tick?.completedAtOffsetSec,
            timestamp: Date.now()
          };
        });
        await db.checklistResults.bulkAdd(checklistRows);
        if (licenseRef.current.plan === 'free') {
          await consumeReturnTrial();
        }
      }

      if (wasFlagged && type === 'return') {
        await db.claims.add(
          buildClaimFromFlag({
            awb: p.awb,
            orderId: p.orderId,
            sku: p.sku,
            qty: p.qty,
            courier: p.courier,
            marketplace: p.marketplace,
            reason: reason ?? 'Damaged',
            recordingId: id,
            returnScanAt: Date.now()
          })
        );
      }

      if (save.errorReason === 'permission_revoked') {
        toast.warn(
          'Vault permission revoked',
          'Vault folder permission was revoked. Saved via Downloads fallback. Reconnect your vault folder in Settings to resume direct disk saves.'
        );
      } else if (save.errorReason === 'disk_full') {
        toast.error(
          'Disk full or storage quota exceeded',
          'Direct disk save failed due to insufficient space. File was passed to Downloads. Please free up disk space.'
        );
      } else if (save.errorReason === 'vault_unavailable') {
        toast.info(
          'Saved via Downloads',
          `${p.awb} · Saved to Downloads. Connect a vault folder in Settings to save directly to disk.`
        );
      } else {
        playSavedBeep();
        toast.success(
          'SAVED to vault',
          `${p.awb} · ${save.mode === 'fs-api' ? save.vaultPath : 'Downloads folder'}${wasFlagged && type === 'return' ? ' · flagged → Pending Claims Queue' : ''}`
        );
      }
    } catch (e) {
      console.error(e);
      toast.error('Save failed', e instanceof Error ? e.message : String(e));
    }
    if (seqRef.current === seq) {
      setStage('idle');
      setRecordingStartedAt(null);
      setParcel(null);
      setPhotos([null, null, null, null]);
      setFlagged(false);
      sinkRef.current?.focus();
    }
  }, [canCollage, toast]);

  useEffect(() => {
    stopAndPersistRef.current = stopAndPersist;
  }, [stopAndPersist]);

  const requestStop = useCallback(() => {
    if (stageRef.current !== 'recording') return;
    if (returnModeRef.current && !selectedConditionRef.current) {
      setShowConditionRequiredWarning(true);
      playErrorBeep();
      toast.warn(
        'Condition tag required',
        'Please select a package condition (Good, Damaged, Wrong item, Empty, or Used) before saving.'
      );
      return;
    }
    if (flaggedRef.current && returnModeRef.current && !reasonRef.current) {
      setReasonOpen(true);
      return;
    }
    void stopAndPersist();
  }, [stopAndPersist, toast]);

  const flagBadReturn = useCallback(() => {
    if (stageRef.current !== 'recording' || !returnModeRef.current) return;
    flaggedRef.current = true;
    setFlagged(true);
    playFlagBeep();
  }, []);

  const handleScan = useCallback(
    async (raw: string) => {
      const code = raw.trim().toUpperCase();
      if (!code) return;

      // Phase 4: Post-print cancellation / hold interception BEFORE starting recording
      if (
        isFeatureEnabled('cancellationInterception') &&
        planHasFeature(licenseRef.current.plan, 'cancellationWatchlist')
      ) {
        const holdEntry = await findCancelledAwb(code);
        if (holdEntry) {
          playErrorBeep();
          triggerInvalidScanFlash(600);
          setCancelledAlert({ awb: holdEntry.awb, reason: holdEntry.reason });
          if (
            isFeatureEnabled('voiceCallouts') &&
            planHasFeature(licenseRef.current.plan, 'voiceCallouts')
          ) {
            speakVoiceCallout(`STOP! Do not ship. Order ${holdEntry.awb} is cancelled.`, {
              enabled: voiceEnabledRef.current,
              urgent: true
            });
          }
          toast.error('DO NOT SHIP — Cancelled / Hold', `${holdEntry.awb}: ${holdEntry.reason}`);
          return;
        }
      }
      setCancelledAlert(null);

      if (isFeatureEnabled('commandBarcodesSheet')) {
        const cmd = parseCommandBarcode(code);
        if (cmd) {
          if (!planHasFeature(licenseRef.current.plan, 'commandBarcodes')) {
            openFeaturePaywall('commandBarcodes');
            return;
          }
          playScanBeep();
          triggerScanFlash(280);
          switch (cmd.action) {
            case 'DISPATCH_MODE':
              setReturnMode(false);
              toast.info(t('commands.toast.dispatchMode'));
              return;
            case 'RETURN_MODE':
              if (!canUseReturnMode) {
                openPaywall({
                  scope: 'claimRadar',
                  plan: 'claimradar',
                  reason: t('recorder.returnTrial.usedBody')
                });
                return;
              }
              setReturnMode(true);
              toast.info(t('commands.toast.returnMode'));
              return;
            case 'STOP_AND_SAVE':
              if (stageRef.current === 'recording') {
                requestStop();
              }
              return;
            case 'FLAG_DAMAGED':
              reasonRef.current = 'Damaged';
              flaggedRef.current = true;
              setFlagged(true);
              playFlagBeep();
              toast.warn(t('commands.toast.flagged'), 'Damaged');
              return;
            case 'FLAG_EMPTY':
              reasonRef.current = 'Empty package';
              flaggedRef.current = true;
              setFlagged(true);
              playFlagBeep();
              toast.warn(t('commands.toast.flagged'), 'Empty package');
              return;
            case 'FLAG_WRONG':
              reasonRef.current = 'Wrong/Swapped item';
              flaggedRef.current = true;
              setFlagged(true);
              playFlagBeep();
              toast.warn(t('commands.toast.flagged'), 'Wrong/Swapped item');
              return;
            case 'FLAG_USED':
              reasonRef.current = 'Used/Worn';
              flaggedRef.current = true;
              setFlagged(true);
              playFlagBeep();
              toast.warn(t('commands.toast.flagged'), 'Used/Worn');
              return;
            case 'RETAKE':
              if (stageRef.current === 'recording' && parcelRef.current?.awb) {
                const awb = parcelRef.current.awb;
                void stopAndPersist().then(() => void startRecordingFor(awb));
              }
              return;
          }
        }
      }

      triggerScanFlash(280);
      if (stageRef.current === 'recording') {
        const currentAwb = parcelRef.current?.awb ?? '';
        if (code === currentAwb) {
          const curElapsed = elapsedRef.current;
          if (curElapsed < RECORDER_CONFIG.duplicateBounceGuardSec) {
            toast.warn(
              'Duplicate scan ignored',
              `AWB ${code} is already being recorded (${curElapsed}s elapsed).`
            );
            return;
          }
          requestStop();
        } else {
          /* Chain: in Return mode enforce condition selection first; otherwise serialize stop → start. */
          if (returnModeRef.current && !selectedConditionRef.current) {
            pendingChainRef.current = code;
            setShowConditionRequiredWarning(true);
            playErrorBeep();
            toast.warn(
              'Condition tag required',
              'Select a return condition before chaining to the next parcel.'
            );
            return;
          }
          playScanBeep();
          const voiceLang = lang === 'hi' ? 'hi' : 'en';
          const speechLang = lang === 'hi' ? 'hi-IN' : 'en-IN';
          if (isChainingRef.current) {
            pendingChainRef.current = code;
            return;
          }
          isChainingRef.current = true;
          try {
            let nextCode: string | null = code;
            while (nextCode) {
              const targetCode = nextCode;
              pendingChainRef.current = null;
              await stopAndPersist();
              if (
                isFeatureEnabled('voiceCallouts') &&
                planHasFeature(licenseRef.current.plan, 'voiceCallouts') &&
                voiceEnabledRef.current
              ) {
                try {
                  const [priorCount, matchedOrder] = await Promise.all([
                    db.recordings.where('awb').equals(targetCode).count(),
                    db.orders.where('awb').equals(targetCode).first()
                  ]);
                  speakVoiceCallout(
                    formatParcelCallout(
                      {
                        qty: matchedOrder?.qty ?? 1,
                        sku: matchedOrder?.sku,
                        size: matchedOrder?.size,
                        isReturn: returnModeRef.current,
                        duplicateCount: priorCount,
                        matched: Boolean(matchedOrder)
                      },
                      voiceLang
                    ),
                    { enabled: true, lang: speechLang }
                  );
                } catch {
                  /* best effort callout */
                }
              }
              await startRecordingFor(targetCode);
              nextCode = pendingChainRef.current;
            }
          } finally {
            isChainingRef.current = false;
          }
        }
      } else if (stageRef.current === 'idle') {
        try {
          const priorCount = await db.recordings.where('awb').equals(code).count();
          if (priorCount > 0) {
            toast.warn(
              'Duplicate AWB detected',
              `AWB ${code} was already recorded ${priorCount} time${priorCount > 1 ? 's' : ''} previously. Starting additional proof recording.`
            );
          }
          if (
            isFeatureEnabled('voiceCallouts') &&
            planHasFeature(licenseRef.current.plan, 'voiceCallouts')
          ) {
            const matchedOrder = await db.orders.where('awb').equals(code).first();
            const voiceLang = lang === 'hi' ? 'hi' : 'en';
            const speechLang = lang === 'hi' ? 'hi-IN' : 'en-IN';
            speakVoiceCallout(
              formatParcelCallout(
                {
                  qty: matchedOrder?.qty ?? 1,
                  sku: matchedOrder?.sku,
                  size: matchedOrder?.size,
                  isReturn: returnModeRef.current,
                  duplicateCount: priorCount,
                  matched: Boolean(matchedOrder)
                },
                voiceLang
              ),
              { enabled: voiceEnabledRef.current, lang: speechLang }
            );
          }
        } catch {
          /* best effort check */
        }
        await startRecordingFor(code);
      }
    },
    [requestStop, startRecordingFor, stopAndPersist, toast, canUseReturnMode, openPaywall, openFeaturePaywall, t, lang, triggerScanFlash, triggerInvalidScanFlash]
  );

  const handleScanRef = useRef(handleScan);
  handleScanRef.current = handleScan;
  const requestStopRef = useRef(requestStop);
  requestStopRef.current = requestStop;
  const flagRef = useRef(flagBadReturn);
  flagRef.current = flagBadReturn;

  const handleToggleTorch = useCallback(async () => {
    if (!scannerRef.current || !hasTorch) return;
    const next = !torchOn;
    const ok = await scannerRef.current.setTorch(next);
    if (ok) setTorchOn(next);
  }, [hasTorch, torchOn]);

  const handleZoomChange = useCallback(
    async (val: number) => {
      setZoomValue(val);
      if (scannerRef.current && zoomRange) {
        await scannerRef.current.setZoom(val);
      }
    },
    [zoomRange]
  );

  const retryCamera = useCallback(async () => {
    const pipeline = pipelineRef.current;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!pipeline || !video || !canvas) return;
    toast.info('Requesting camera access...');
    const bound = await pipeline.bind(video, canvas, primaryCamIdRef.current || undefined);
    setMode(bound);
    const err = pipeline.cameraErrorType;
    setCameraError(err);
    if (bound === 'camera') {
      void pipeline.listVideoDevices().then(setAvailableCameras);
      setCameraBlocked(false);
      setCameraError(null);
      toast.success('Camera connected', 'Live webcam stream initialized successfully.');
      scannerRef.current?.stop();
      const sc = await startCameraScanner(video, (code) => handleScanRef.current(code), {
        isRecording: () => stageRef.current === 'recording',
        onStatus: (status, detail) => setScanner({ status, detail }),
        onInvalidScan: (raw, err) => {
          triggerInvalidScanFlash(400);
          toast.warn('Invalid barcode', `${err || 'Code not recognized'}. Re-align the label.`);
        }
      });
      scannerRef.current = sc;
      setHasTorch(sc.hasTorch);
      setTorchOn(sc.isTorchOn());
      const zRange = sc.getZoomRange();
      setZoomRange(zRange);
      if (zRange) setZoomValue(sc.getZoom());
    } else {
      if (err === 'permission_denied') {
        setCameraBlocked(true);
        toast.error(
          'Permission still denied',
          'Please enable camera access in your browser address bar.'
        );
      } else if (err === 'in_use') {
        toast.warn('Camera still in use', 'Please close other applications using your webcam.');
      } else if (err === 'not_found') {
        toast.warn(
          'No camera found',
          'Please connect a USB webcam or open your laptop privacy shutter.'
        );
      }
    }
  }, [toast, triggerInvalidScanFlash]);

  /* ── wiring: pipeline, HID gun, camera scanner, keyboard, visibility ──────────── */

  useEffect(() => {
    let cancelled = false;
    const pipeline = new RecordingPipeline();
    pipelineRef.current = pipeline;
    const hid = startHidListener((code) => void handleScanRef.current(code), {
      onInvalidScan: (raw, err) => {
        triggerInvalidScanFlash(400);
        toast.warn(
          'Invalid scan detected',
          `${err || 'Barcode did not meet validation rules'}. Check your label.`
        );
      }
    });

    void (async () => {
      await new Promise((r) => setTimeout(r, 60));
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || cancelled) return;
      const bound = await pipeline.bind(video, canvas, primaryCamIdRef.current || undefined);
      if (cancelled) {
        void pipeline.release();
        return;
      }
      setMode(bound);
      const err = pipeline.cameraErrorType;
      setCameraError(err);
      if (bound === 'camera') {
        void pipeline.listVideoDevices().then(setAvailableCameras);
        setCameraBlocked(false);
        setCameraError(null);
        const sc = await startCameraScanner(video, (code) => void handleScanRef.current(code), {
          isRecording: () => stageRef.current === 'recording',
          onStatus: (status, detail) => setScanner({ status, detail }),
          onInvalidScan: (raw, scanErr) => {
            triggerInvalidScanFlash(400);
            toast.warn(
              'Invalid barcode',
              `${scanErr || 'Code not recognized'}. Re-align the label.`
            );
          }
        });
        if (cancelled) {
          sc.stop();
          return;
        }
        scannerRef.current = sc;
        setHasTorch(sc.hasTorch);
        setTorchOn(sc.isTorchOn());
        const zRange = sc.getZoomRange();
        setZoomRange(zRange);
        if (zRange) setZoomValue(sc.getZoom());
      } else {
        if (err === 'permission_denied') {
          setCameraBlocked(true);
          toast.error(
            'Camera permission denied',
            'Camera access was blocked by your browser. Please allow camera permissions in site settings or the address bar, then click Retry.'
          );
        } else if (err === 'not_found') {
          // No floating toast on initial mount — inline NoCameraBanner / CameraDiagnostic already informs the user.
        } else if (err === 'in_use') {
          toast.warn(
            'Camera is in use',
            'Your webcam is currently being used by another application.'
          );
        }
        setScanner({ status: 'idle', detail: 'demo scene (no webcam)' });
      }
    })();

    return () => {
      cancelled = true;
      hid.stop();
      scannerRef.current?.stop();
      // Clear lingering recorder-only toasts when leaving /#/recorder
      window.dispatchEvent(new CustomEvent('cp-toast-clear', { detail: { match: 'No camera found' } }));
      if (unregisterCrashGuardRef.current) {
        unregisterCrashGuardRef.current();
        unregisterCrashGuardRef.current = null;
      }
      if (pipeline.recording) {
        if (emergencySaveRef.current) {
          void emergencySaveRef.current('unmount while recording').finally(() => {
            void pipeline.release();
          });
        } else {
          void pipeline.release();
        }
      } else {
        void pipeline.release();
      }
    };
  }, [toast, triggerInvalidScanFlash]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && stageRef.current === 'recording') {
        notifyToast({
          tone: 'warn',
          title: 'Tab is in background',
          message: `${BRAND.name} is backgrounded. Keep this tab visible to ensure full 24fps video recording.`
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (pipelineRef.current?.recording) {
        if (emergencySaveRef.current) {
          void emergencySaveRef.current('beforeunload');
        }
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (
        e.code === 'Space' &&
        stageRef.current === 'recording' &&
        !inEditable
      ) {
        e.preventDefault();
        requestStopRef.current();
      }
      if (e.key === 'F2' && stageRef.current === 'recording' && returnModeRef.current) {
        e.preventDefault();
        flagRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(
    () => () => {
      pairingRef.current?.dispose();
      peerConnRef.current?.close();
      if (phoneVideoRef.current) {
        phoneVideoRef.current.srcObject = null;
      }
    },
    []
  );

  async function runPairingRoom() {
    setPairingBusy(true);
    try {
      if (pairingRef.current) {
        pairingRef.current.dispose();
      }
      if (peerConnRef.current) {
        peerConnRef.current.close();
      }

      // Initialize WebRTC connection with STUN
      const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
      peerConnRef.current = pc;

      // Handle remote video stream from companion phone
      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setPhoneStream(event.streams[0]);
          if (phoneVideoRef.current) {
            phoneVideoRef.current.srcObject = event.streams[0];
            void phoneVideoRef.current.play().catch(() => {});
          }
        }
      };

      // Handle WebRTC RTCDataChannel for chunked checksummed transfer
      pc.ondatachannel = (event) => {
        const dc = event.channel;
        setupDataChannelReceiver(dc as any, {
          onProgress: (p: { percent: number }) => {
            setPhoneTransferProgress(p.percent);
          },
          onVerified: async ({ videoBlob, metadata, mime }: any) => {
            setPhoneTransferProgress(null);
            try {
              playSavedBeep();
              toast.success(
                'Phone recording verified',
                `AWB ${metadata.awb} received and SHA-256 verified directly from phone.`
              );

              // Save to disk Evidence Vault (Rule 4 & Rule 11)
              const mode = metadata.mode || 'dispatch';
              const startedAt =
                typeof metadata.startedAt === 'number' && Number.isFinite(metadata.startedAt)
                  ? metadata.startedAt
                  : Date.now();
              const endedAt = Date.now();
              const durationSec =
                typeof metadata.durationSec === 'number' &&
                Number.isFinite(metadata.durationSec) &&
                metadata.durationSec > 0
                  ? Math.round(metadata.durationSec)
                  : Math.max(1, Math.round((endedAt - startedAt) / 1000));

              let integrityFields: {
                sha256?: string;
                prevHash?: string;
                hashChainedAt?: number;
              } = {};
              if (
                isFeatureEnabled('sha256HashChain') &&
                planHasFeature(licenseRef.current.plan, 'sha256HashChain')
              ) {
                try {
                  const sealed = await sealRecordingIntegrity(videoBlob, {
                    awb: metadata.awb,
                    orderId: metadata.orderId,
                    sku: metadata.sku,
                    type: mode,
                    startedAt,
                    durationSec,
                    videoMime: mime,
                    dualCamera: false
                  });
                  integrityFields = {
                    sha256: sealed.sha256,
                    prevHash: sealed.prevHash,
                    hashChainedAt: sealed.hashChainedAt
                  };
                } catch {
                  /* preserve recording save even if hashing unavailable */
                }
              }

              const id = await db.recordings.add({
                awb: metadata.awb,
                orderId: metadata.orderId,
                sku: metadata.sku,
                qty: metadata.qty,
                size: metadata.size || 'STD',
                courier: 'Unknown',
                marketplace: 'Unknown',
                type: mode,
                startedAt,
                endedAt,
                durationSec,
                videoMime: mime,
                videoBytes: videoBlob.size,
                photoBytes: 0,
                photoCollage: false,
                vaultPath: vaultSubPath(mode, startedAt, metadata.awb),
                demo: false,
                flagged: false,
                sha256: integrityFields.sha256,
                prevHash: integrityFields.prevHash,
                hashChainedAt: integrityFields.hashChainedAt
              });

              await cacheRecordingMedia(id, videoBlob, null);
              const save = await saveRecordingFiles({
                awb: metadata.awb,
                type: mode,
                startedAt,
                video: videoBlob,
                videoMime: mime,
                photo: null
              });
              await db.recordings.update(id, { vaultPath: save.vaultPath });
              void trackFirstRecordingSaved();
              void ensurePersistentStorageAfterFirstSave();
            } catch (err) {
              playErrorBeep();
              toast.error(
                'Could not save phone recording',
                err instanceof Error
                  ? `${err.message}. Keep the video on your phone and retry.`
                  : 'Unexpected storage error. Keep the video on your phone and retry.'
              );
            }
          },
          onError: (err: any) => {
            setPhoneTransferProgress(null);
            playErrorBeep();
            toast.error('Phone transfer verification failed', err.message);
          }
        });
      };

      // ICE candidates back to phone over signaling
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void pairingRef.current?.sendSignal({
            type: 'candidate',
            candidate: event.candidate
          });
        }
      };

      const session = await startPhonePairing({
        onScan: (code) => void handleScanRef.current(code),
        onPhoneConnected: ({ deviceId }) => {
          setPairedPhone({ deviceId });
          toast.success(
            'Phone companion paired',
            `Smartphone camera & scanner active (${deviceId})`
          );
        },
        onPhoneDisconnected: () => {
          setPairedPhone(null);
          setPhoneStream(null);
          if (phoneVideoRef.current) {
            phoneVideoRef.current.srcObject = null;
          }
          toast.info('Phone companion disconnected');
        },
        onSignal: async (signal: any) => {
          if (pc.signalingState === 'closed') return;
          try {
            if (signal.type === 'offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await session.sendSignal({
                type: 'answer',
                sdp: answer
              });
            } else if (signal.type === 'candidate' && signal.candidate) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            }
          } catch (sigErr) {
            console.warn('[VideoRecorderStation] WebRTC signaling error:', sigErr);
          }
        }
      });

      pairingRef.current = session;
      const { renderUpiQr } = await import('../../lib/upi');
      // 2-minute single-use token in QR payload
      const qr = await renderUpiQr(pairingQrPayload(session.code, session.token), 180);
      setPairing({ code: session.code, qr });
      toast.success(
        'Pairing room open',
        `Scan the QR with your smartphone — 2-minute token active.`
      );
    } catch (e) {
      if (!pairingRef.current && peerConnRef.current) {
        peerConnRef.current.close();
        peerConnRef.current = null;
      }
      if (e instanceof FeatureLockedError) {
        openPaywall({ plan: e.requiredPlan, reason: e.message, scope: 'recordings' });
        return;
      }
      toast.error('Pairing failed', e instanceof Error ? e.message : String(e));
    } finally {
      setPairingBusy(false);
    }
  }

  function startPairingRoom() {
    if (!planHasFeature(licenseRef.current.plan, 'phoneCompanion')) {
      openFeaturePaywall('phoneCompanion');
      return;
    }
    guardOnlineAction(
      {
        actionLabel: 'Wireless Phone Pairing',
        customNote:
          'Live Wi-Fi phone pairing requires internet. Local webcam and USB barcode scanner recording continue working offline.'
      },
      () => {
        void runPairingRoom();
      }
    );
  }

  const handleRetryCamera = useCallback(() => {
    void retryCamera();
  }, [retryCamera]);

  const handleUpgradeCollage = useCallback(() => {
    openPaywall({ scope: 'collage', plan: 'claimradar' });
  }, [openPaywall]);

  const handleToggleScale = useCallback(() => {
    if (scaleHandle) {
      void scaleHandle.disconnect();
      setScaleHandle(null);
      return;
    }
    if (!planHasFeature(licenseRef.current.plan, 'weighingScale')) {
      openFeaturePaywall('weighingScale');
      return;
    }
    if (!isWebSerialSupported()) {
      toast.warn(t('captureDetails.scaleUnsupported'));
      return;
    }
    void connectSerialScale(
      (reading) => setWeightGrams(String(reading.grams)),
      (msg) => toast.error(t('captureDetails.scaleError'), msg)
    )
      .then((h) => {
        if (h) {
          setScaleHandle(h);
          toast.success(t('captureDetails.scaleConnected'));
        }
      })
      .catch((err) => {
        if (err instanceof FeatureLockedError) {
          openPaywall({ plan: err.requiredPlan, reason: err.message, scope: 'recordings' });
          return;
        }
        toast.error(t('captureDetails.scaleError'), err instanceof Error ? err.message : String(err));
      });
  }, [scaleHandle, toast, t, openPaywall, openFeaturePaywall]);

  const handleAddItemScan = useCallback(() => {
    const res = addItemScan(itemScans, itemScanInput);
    if (res.ok) {
      setItemScans(res.entries);
      setItemScanInput('');
    } else if (res.reason === 'duplicate_serial') {
      toast.warn(t('captureDetails.duplicateSerial'));
    }
  }, [itemScans, itemScanInput, toast, t]);

  const handleSealChange = useCallback((val: string) => {
    setSealId(val);
  }, []);

  const containerFormat = pipelineRef.current?.containerFormat ?? 'unknown';
  const isWebM = containerFormat === 'webm';

  return (
    <div className={cn('space-y-5', className)}>
      <PageHeader
        icon={Video}
        kicker="MODULE B"
        title={`${BRAND.name} AWB Recorder`}
        subtitle="Scan → uncut video starts itself → scan the next parcel to chain instantly"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Primary Camera selector — available on ALL tiers (separate from Warehouse CAM 2 PiP) */}
            <div className="glass-soft flex min-w-0 max-w-full items-center gap-1.5 px-2.5 py-1.5">
              <Camera
                className={cn(
                  'h-3.5 w-3.5 shrink-0',
                  mode === 'camera' ? 'text-success-400' : 'text-slate-400'
                )}
              />
              <select
                aria-label={t('recorder.primaryCam.selectLabel')}
                data-testid="primary-camera-select"
                disabled={stage === 'recording' || switchingCamera}
                value={primaryCamId}
                onFocus={() => {
                  void pipelineRef.current?.listVideoDevices().then(setAvailableCameras);
                }}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setPrimaryCamId(nextId);
                  try {
                    if (nextId) localStorage.setItem('saboot_primary_camera_id', nextId);
                    else localStorage.removeItem('saboot_primary_camera_id');
                  } catch {
                    /* ignore storage errors */
                  }
                  const pipeline = pipelineRef.current;
                  const video = videoRef.current;
                  if (!pipeline || !video) return;
                  setSwitchingCamera(true);
                  void (async () => {
                    try {
                      scannerRef.current?.stop();
                      const nextMode = await pipeline.switchPrimaryCamera(nextId);
                      setMode(nextMode);
                      setCameraError(pipeline.cameraErrorType);
                      if (nextMode === 'camera') {
                        setCameraBlocked(false);
                        const sc = await startCameraScanner(
                          video,
                          (code) => void handleScanRef.current(code),
                          {
                            isRecording: () => stageRef.current === 'recording',
                            onStatus: (status, detail) => setScanner({ status, detail }),
                            onInvalidScan: (_raw, scanErr) => {
                              triggerInvalidScanFlash(400);
                              toast.warn(
                                'Invalid barcode',
                                `${scanErr || 'Code not recognized'}. Re-align the label.`
                              );
                            }
                          }
                        );
                        scannerRef.current = sc;
                        setHasTorch(sc.hasTorch);
                        setTorchOn(sc.isTorchOn());
                        const zRange = sc.getZoomRange();
                        setZoomRange(zRange);
                        if (zRange) setZoomValue(sc.getZoom());
                        toast.success(t('recorder.primaryCam.switched'));
                      } else {
                        toast.warn(t('recorder.primaryCam.unavailable'));
                      }
                    } finally {
                      setSwitchingCamera(false);
                    }
                  })();
                }}
                className="max-w-[140px] min-w-0 bg-transparent text-[11px] text-slate-200 focus:outline-none disabled:opacity-50 sm:max-w-[180px]"
              >
                <option value="" className="bg-ink-900">
                  {t('recorder.primaryCam.defaultOption')}
                </option>
                {availableCameras.map((cam, idx) => (
                  <option key={cam.deviceId || idx} value={cam.deviceId} className="bg-ink-900">
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={stage === 'recording' || switchingCamera}
                onClick={() => {
                  void pipelineRef.current?.listVideoDevices().then((list) => {
                    setAvailableCameras(list);
                    toast.info(t('recorder.pip.refreshed', { count: String(list.length) }));
                  });
                }}
                aria-label={t('recorder.primaryCam.refreshLabel')}
                title={t('recorder.primaryCam.refreshLabel')}
                data-testid="primary-camera-refresh-btn"
                className="rounded p-0.5 text-slate-400 transition hover:bg-ink-800 hover:text-success-300 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            {isFeatureEnabled('dualCameraPip') &&
              (canDualCam ? (
                <div className="glass-soft flex min-w-0 max-w-full items-center gap-1.5 px-2.5 py-1.5">
                  <Camera className={cn('h-3.5 w-3.5 shrink-0', pipActive ? 'text-proof-400' : 'text-slate-400')} />
                  <select
                    aria-label={t('recorder.pip.selectLabel')}
                    value={secondaryCamId}
                    onFocus={() => {
                      void pipelineRef.current?.listVideoDevices().then(setAvailableCameras);
                    }}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSecondaryCamId(nextId);
                      if (!nextId) {
                        pipelineRef.current?.detachSecondaryCamera();
                        setPipActive(false);
                        return;
                      }
                      void pipelineRef.current?.attachSecondaryCamera(nextId).then((ok) => {
                        setPipActive(ok);
                        if (ok) {
                          toast.success(t('recorder.pip.connected'));
                        } else {
                          toast.error(t('recorder.pip.failed'));
                        }
                      });
                    }}
                    className="max-w-[140px] min-w-0 bg-transparent text-[11px] text-slate-200 focus:outline-none sm:max-w-[180px]"
                  >
                    <option value="" className="bg-ink-900">
                      {t('recorder.pip.offOption')}
                    </option>
                    {availableCameras.map((cam, idx) => (
                      <option key={cam.deviceId || idx} value={cam.deviceId} className="bg-ink-900">
                        {cam.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      void pipelineRef.current?.listVideoDevices().then((list) => {
                        setAvailableCameras(list);
                        toast.info(t('recorder.pip.refreshed', { count: String(list.length) }));
                      });
                    }}
                    aria-label={t('recorder.pip.refreshLabel')}
                    title={t('recorder.pip.refreshLabel')}
                    className="rounded p-0.5 text-slate-400 transition hover:bg-ink-800 hover:text-proof-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  icon={Lock}
                  onClick={() => openFeaturePaywall('dualCameraPip')}
                  data-testid="dual-cam-locked-btn"
                >
                  {t('recorder.pip.selectLabel')}
                </Button>
              ))}
            {isFeatureEnabled('commandBarcodesSheet') && (
              <Button
                variant="outline"
                size="sm"
                icon={canCommandBarcodes ? QrCode : Lock}
                onClick={() => {
                  if (!canCommandBarcodes) {
                    openFeaturePaywall('commandBarcodes');
                    return;
                  }
                  setCommandSheetOpen(true);
                }}
                data-testid="open-command-sheet-btn"
              >
                {t('commands.toolbarButton')}
              </Button>
            )}
            {isFeatureEnabled('cancellationInterception') && (
              <Button
                variant="outline"
                size="sm"
                icon={canCancelWatch ? Ban : Lock}
                onClick={() => {
                  if (!canCancelWatch) {
                    openFeaturePaywall('cancellationWatchlist');
                    return;
                  }
                  setCancelModalOpen(true);
                }}
                data-testid="open-cancel-watch-btn"
              >
                {t('cancelWatch.toolbarButton')}
              </Button>
            )}
            {isFeatureEnabled('sixAngleCapture') && (
              <Button
                variant="outline"
                size="sm"
                icon={canSixAngle ? Grid3x3 : Lock}
                onClick={() => {
                  if (!canSixAngle) {
                    openFeaturePaywall('sixAngleCapture');
                    return;
                  }
                  setSixAngleOpen(true);
                }}
                data-testid="open-six-angle-btn"
              >
                {t('sixAngle.toolbarButton')}
              </Button>
            )}
            {isFeatureEnabled('voiceCallouts') && (
              <Button
                variant={canVoice && voiceEnabled ? 'secondary' : 'ghost'}
                size="sm"
                icon={!canVoice ? Lock : voiceEnabled ? Volume2 : VolumeX}
                onClick={() => {
                  if (!canVoice) {
                    openFeaturePaywall('voiceCallouts');
                    return;
                  }
                  setVoiceEnabled((v) => !v);
                }}
                aria-label={t('voice.toggleLabel')}
                data-testid="voice-callout-toggle"
              >
                {canVoice ? (voiceEnabled ? t('voice.on') : t('voice.off')) : t('voice.off')}
              </Button>
            )}
            <div className="glass-soft flex items-center gap-3 px-3 py-2">
              <Toggle
                checked={returnMode}
                onChange={(next) => {
                  if (next && !canUseReturnMode) {
                    openPaywall({
                      scope: 'claimRadar',
                      plan: 'claimradar',
                      reason: t('recorder.returnTrial.usedBody')
                    });
                    return;
                  }
                  setReturnMode(next);
                }}
                label={<span className="text-xs">Return Unboxing Mode</span>}
              />
              {!planHasFeature(license.plan, 'claimRadar') && freeReturnsLeft > 0 && (
                <Badge tone="proof" data-testid="free-return-left-badge">
                  {t('recorder.returnTrial.oneLeft')}
                </Badge>
              )}
            </div>
          </div>
        }
      />

      {cancelledAlert && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-danger-500 bg-danger-500/15 px-4 py-3 text-sm text-danger-200"
          data-testid="cancelled-intercept-banner"
        >
          <div className="flex items-center gap-2.5">
            <Ban className="h-5 w-5 shrink-0 text-danger-400" />
            <span>
              <strong>{t('cancelWatch.bannerTitle')}</strong> — AWB{' '}
              <span className="font-mono font-bold text-white">{cancelledAlert.awb}</span>:{' '}
              {cancelledAlert.reason}
            </span>
          </div>
          <Button variant="secondary" size="xs" onClick={() => setCancelledAlert(null)}>
            {t('common.close')}
          </Button>
        </div>
      )}

      {cameraError && (
        <CameraDiagnostic errorType={cameraError} onRetry={() => void retryCamera()} />
      )}

      {mode === 'demo' && !cameraError && <NoCameraBanner onRetry={handleRetryCamera} />}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* ── Stage + controls ─────────────────────────────────────── */}
        <div className="space-y-4 xl:col-span-2">
          <div
            className={cn(
              'relative overflow-hidden rounded-2xl border-2 bg-ink-950 transition-colors duration-300',
              stage === 'recording'
                ? 'border-danger-500/70 shadow-[0_12px_44px_-18px_rgba(239,68,68,0.55)]'
                : 'border-line'
            )}
          >
            <canvas ref={canvasRef} className="block aspect-video w-full" />
            <video ref={videoRef} className="hidden" playsInline muted />

            {/* Scan flash ring */}
            {scanFlash && (
              <m.div
                initial={{ opacity: 0.85, scale: 0.98 }}
                animate={{ opacity: 0, scale: 1.02 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0 z-30 rounded-2xl border-2 border-proof-400 shadow-[0_0_24px_rgba(201,164,92,0.6)]"
              />
            )}

            {/* Invalid scan flash ring */}
            {invalidScanFlash && (
              <m.div
                initial={{ opacity: 0.9, scale: 0.98 }}
                animate={{ opacity: 0, scale: 1.02 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0 z-30 rounded-2xl border-2 border-danger-500 shadow-[0_0_28px_rgba(239,68,68,0.7)]"
              />
            )}

            {/* Saving feedback overlay */}
            {stage === 'saving' && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm">
                <AnimatedCheckDraw size={52} className="text-proof-400" />
                <div className="mt-4 font-display text-lg font-bold text-white">
                  Saving Evidence…
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400">
                  Finalizing video &amp; photo collage
                </div>
              </div>
            )}

            {/* Idle overlay */}
            {stage === 'idle' &&
              (mode === 'camera' ? (
                /* Live camera: keep center frame completely clear so barcodes are visible & sharp */
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between px-3 py-2.5 sm:py-4">
                  <div className="scanline absolute inset-x-8 h-px animate-scan-y rounded-full bg-proof-400/80 shadow-[0_0_14px_color-mix(in_srgb,var(--cp-accentsolid)_75%,transparent)]" />
                  <div className="absolute left-4 top-11 h-6 w-6 border-l-2 border-t-2 border-proof-400/85 sm:left-5 sm:top-12 sm:h-8 sm:w-8" />
                  <div className="absolute right-4 top-11 h-6 w-6 border-r-2 border-t-2 border-proof-400/85 sm:right-5 sm:top-12 sm:h-8 sm:w-8" />
                  <div className="absolute bottom-11 left-4 h-6 w-6 border-b-2 border-l-2 border-proof-400/85 sm:bottom-12 sm:left-5 sm:h-8 sm:w-8" />
                  <div className="absolute bottom-11 right-4 h-6 w-6 border-b-2 border-r-2 border-proof-400/85 sm:bottom-12 sm:right-5 sm:h-8 sm:w-8" />

                  <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1 text-[11px] font-semibold tracking-wider text-pure-white shadow-lg backdrop-blur-sm sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-[11px]">
                    <ScanLine className="h-3 w-3 animate-rec-pulse text-success-300 sm:h-3.5 sm:w-3.5" />
                    <span>
                      {returnMode ? t('recorder.status.returnUnboxing') : t('recorder.status.waitingForScan')}
                    </span>
                  </div>

                  <div className="relative z-10 rounded-full border border-white/10 bg-black/75 px-3 py-1 text-center font-mono text-[11px] text-pure-white/90 shadow-lg backdrop-blur-sm sm:px-3.5 sm:text-[11px]">
                    {returnMode ? (
                      t('recorder.status.holdReturnBarcode')
                    ) : (
                      <>
                        {t('recorder.status.holdAwbBarcode')}
                        <span className="hidden sm:inline"> — or type below &amp; press Enter</span>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px]">
                  <div className="scanline absolute inset-x-6 h-px animate-scan-y rounded-full bg-proof-400/60 shadow-[0_0_12px_color-mix(in_srgb,var(--cp-accentsolid)_50%,transparent)]" />
                  <div className="absolute left-4 top-14 h-7 w-7 border-l-2 border-t-2 border-proof-400/60" />
                  <div className="absolute right-4 top-14 h-7 w-7 border-r-2 border-t-2 border-proof-400/60" />
                  <div className="absolute bottom-16 left-4 h-7 w-7 border-b-2 border-l-2 border-proof-400/60" />
                  <div className="absolute bottom-16 right-4 h-7 w-7 border-b-2 border-r-2 border-proof-400/60" />
                  <div className="relative z-10 flex flex-col items-center rounded-2xl border border-white/10 bg-black/70 px-6 py-5 text-center shadow-xl backdrop-blur-sm">
                    <ScanLine className="h-9 w-9 animate-rec-pulse text-success-300" />
                    <div className="mt-3 font-display text-lg font-bold tracking-[0.14em] text-pure-white sm:text-xl sm:tracking-[0.2em]">
                      {returnMode ? t('recorder.status.returnUnboxingScan') : t('recorder.status.waitingForScan')}
                    </div>
                    <div className="mt-2 max-w-[280px] font-mono text-xs leading-relaxed text-pure-white/80 sm:max-w-none">
                      {returnMode
                        ? t('recorder.status.scanReturnPrompt')
                        : t('recorder.status.scanAwbPrompt')}
                    </div>
                    {returnMode && (
                      <Badge tone="warn" className="mt-3">
                        RETURN UNBOXING MODE — Continuous Uncut Video Required
                      </Badge>
                    )}
                    {mode && (
                      <Badge tone="warn" className="mt-3">
                        DEMO CAMERA
                      </Badge>
                    )}
                  </div>
                </div>
              ))}

            {/* Recording HUD */}
            {stage === 'recording' && !returnMode && (
              <>
                <div className="pointer-events-none absolute inset-0 bg-black/15" />
                <RecordingStepsHud startedAt={recordingStartedAt} />
              </>
            )}

            {flagged && stage === 'recording' && (
              <div className="absolute left-1/2 top-14 flex -translate-x-1/2 animate-rec-pulse items-center gap-2 rounded-lg border border-danger-500/60 bg-danger-500/25 px-4 py-2 font-display text-sm font-bold tracking-widest text-danger-300 backdrop-blur">
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                FLAGGED: BAD RETURN, pick a reason on stop
              </div>
            )}
          </div>

          {returnMode && (
            <ReturnChecklistOverlay
              marketplace={parcel?.marketplace}
              isRecording={stage === 'recording'}
              linkedDispatch={linkedDispatch}
              selectedCondition={selectedCondition}
              onSelectCondition={handleSelectCondition}
              stepTicks={stepTicks}
              onToggleStep={handleToggleStep}
              showConditionRequiredWarning={showConditionRequiredWarning}
            />
          )}

          {/* Scan sink + controls */}
          {stage === 'recording' ? (
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <RecordingTimerHud
                startedAt={recordingStartedAt}
                awb={parcel?.awb}
                marketplace={parcel?.marketplace}
                targetSizeMB={
                  parcel?.marketplace && parcel.marketplace !== 'Unknown'
                    ? getMarketplaceVideoLimitConfig(parcel.marketplace).maxVideoMB
                    : targetSizeMB
                }
                targetSizeVerified={
                  parcel?.marketplace ? isMarketplaceVideoLimitVerified(parcel.marketplace) : false
                }
                elapsedRef={elapsedRef}
              />
              {returnMode && (
                <Button variant="danger" icon={Flag} onClick={flagBadReturn}>
                  Flag Bad Return <Kbd className="ml-1">F2</Kbd>
                </Button>
              )}
              <Button variant="primary" size="lg" icon={Square} onClick={requestStop}>
                Stop &amp; Save <Kbd className="ml-1">Space</Kbd>
              </Button>
              <div className="font-mono text-[11px] text-slate-500">
                scan next parcel → instant chain
              </div>
            </Card>
          ) : stage === 'saving' ? (
            <Card className="flex items-center gap-3 p-4 text-sm text-slate-300">
              <span className="h-2.5 w-2.5 animate-rec-pulse rounded-full bg-proof-400" />
              Writing evidence to the vault…
            </Card>
          ) : (
            <Card className="p-3 sm:p-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <div className="glass-soft flex h-11 min-w-0 flex-1 items-center gap-2.5 px-3.5 sm:h-12 sm:gap-3 sm:px-4">
                    <ScanLine className="h-4 w-4 shrink-0 text-success-400" />
                    <input
                      ref={sinkRef}
                      data-scansink="true"
                      aria-label="Scan or type AWB barcode"
                      placeholder="Scan or type AWB number"
                      className="h-full min-w-0 flex-1 bg-transparent font-mono text-sm tracking-normal text-white placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none focus-visible:outline-none"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const value = (e.target as HTMLInputElement).value;
                          if (value.trim()) {
                            void handleScan(value);
                            (e.target as HTMLInputElement).value = '';
                          }
                        }
                      }}
                    />
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    className="min-h-[44px] shrink-0 px-4 sm:hidden"
                    onClick={() => {
                      const el = sinkRef.current;
                      const value = el?.value ?? '';
                      if (value.trim()) {
                        void handleScan(value);
                        if (el) el.value = '';
                      } else {
                        el?.focus();
                      }
                    }}
                  >
                    Start
                  </Button>
                </div>
                <div className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex">
                  <Kbd>Enter</Kbd> confirms · <Kbd>Space</Kbd> stops · <Kbd>F2</Kbd> flags
                </div>
              </div>
            </Card>
          )}

          {/* Listener status & format info */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="success">
              <Usb className="h-3 w-3" /> USB Gun armed
            </Badge>
            <Badge
              tone={
                scanner.status === 'running'
                  ? 'success'
                  : scanner.status === 'error'
                    ? 'danger'
                    : 'neutral'
              }
            >
              <Camera className="h-3 w-3" />
              {scanner.status === 'running'
                ? `Camera scanner · ${scanner.detail ?? 'active'}`
                : scanner.status === 'error'
                  ? `Camera scanner error — ${scanner.detail ?? ''}`
                  : (scanner.detail ?? 'Camera scanner idle')}
            </Badge>

            {hasTorch && (
              <Button
                variant={torchOn ? 'primary' : 'secondary'}
                size="xs"
                icon={Flashlight}
                onClick={() => void handleToggleTorch()}
              >
                {torchOn ? 'Torch On' : 'Torch Off'}
              </Button>
            )}

            {zoomRange && (
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-ink-950/80 px-2.5 py-1 text-xs text-slate-300">
                <ZoomIn className="h-3 w-3 text-slate-400" />
                <input
                  type="range"
                  aria-label="Camera zoom"
                  min={zoomRange.min}
                  max={zoomRange.max}
                  step={zoomRange.step}
                  value={zoomValue}
                  onChange={(e) => void handleZoomChange(Number(e.target.value))}
                  className="h-1 w-14 cursor-pointer accent-proof-500"
                />
                <span className="font-mono text-[11px]">{zoomValue.toFixed(1)}x</span>
              </div>
            )}

            <Badge tone={isWebM ? 'warn' : 'proof'}>FORMAT: {containerFormat.toUpperCase()}</Badge>
            {isWebM && (
              <span className="text-[11px] text-warn-400/80">
                (WebM format used — browser has no native MP4 encoder)
              </span>
            )}

            {isPhonePairingConfigured() ? (
              pairing ? (
                <div className="flex items-center gap-2">
                  <Badge tone={pairedPhone ? 'proof' : 'info'}>
                    <QrCode className="h-3 w-3 mr-1" />
                    {pairedPhone
                      ? `Phone ${pairedPhone.deviceId} connected`
                      : `Phone room ${pairing.code} — open`}
                  </Badge>
                  {phoneTransferProgress !== null && (
                    <Badge tone="warn">Receiving video {phoneTransferProgress}%</Badge>
                  )}
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="xs"
                  loading={pairingBusy}
                  onClick={startPairingRoom}
                  data-testid="start-phone-pairing-btn"
                >
                  {canPhoneCompanion ? (
                    <QrCode className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  )}{' '}
                  Start phone pairing room
                </Button>
              )
            ) : (
              <Badge tone="outline">Phone — not configured</Badge>
            )}
          </div>

          <video ref={phoneVideoRef} playsInline autoPlay muted className="hidden" />

          {pairing?.qr && !pairedPhone && (
            <Card className="flex items-center gap-4 p-4">
              <img
                src={pairing.qr}
                alt={`Pairing room ${pairing.code}`}
                className="qr-plate h-28 w-28 rounded-lg p-1"
              />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white">Room {pairing.code}</div>
                <div className="mt-1 text-xs text-slate-400">
                  Scan this QR with your smartphone. Pairs via short-lived (2-minute) token over
                  WebRTC peer-to-peer.
                </div>
              </div>
            </Card>
          )}
        </div>

        {/* ── Sidebar ──────────────────────────────────────────────── */}
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <div className="font-display text-base font-bold text-white">Current parcel</div>
              {parcel && !parcel.matched && <Badge tone="warn">not in memory</Badge>}
            </div>
            {parcel && stage !== 'idle' ? (
              <div className="mt-4 space-y-3">
                <div className="font-mono text-2xl font-bold tracking-wider text-white mono-tabular">
                  {parcel.awb}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="proof">{parcel.sku}</Badge>
                  {parcel.size && <Badge tone="neutral">Size {parcel.size}</Badge>}
                  <Badge tone={parcel.qty > 1 ? 'warn' : 'neutral'}>Qty {parcel.qty}</Badge>
                  <Badge tone="info">{parcel.courier}</Badge>
                  <Badge tone="outline">{parcel.marketplace}</Badge>
                </div>
                <div className="font-mono text-[11px] text-slate-500">Order {parcel.orderId}</div>
                {!parcel.matched && (
                  <div className="rounded-lg border border-warn-500/30 bg-warn-500/8 p-2.5 text-[11px] text-warn-300">
                    AWB not found in label memory — recording anyway. Crop its label in SmartLabel
                    Studio to auto-match next time.
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 text-sm text-slate-500">
                Scan a barcode and the matched Order ID, SKU, Size, Qty &amp; courier appear here
                instantly.
              </div>
            )}
          </Card>

          <PhotoSlotsPanel
            photos={photos}
            canCollage={canCollage}
            onUpgradeClick={handleUpgradeCollage}
          />

          <ForensicsPanel
            weightGrams={weightGrams}
            onWeightChange={setWeightGrams}
            scaleConnected={Boolean(scaleHandle)}
            onToggleScale={handleToggleScale}
            sealId={sealId}
            onSealChange={handleSealChange}
            returnMode={returnMode}
            linkedDispatch={linkedDispatch}
            itemScanInput={itemScanInput}
            onItemScanInputChange={setItemScanInput}
            onAddItemScan={handleAddItemScan}
            itemScans={itemScans}
            operators={operators}
            activeOperatorId={activeOperatorId}
            onOperatorChange={setActiveOperatorId}
          />

          <RecentRecordingsPanel recent={recent} />
        </div>
      </div>

      {/* Flag reason picker */}
      <Modal
        open={reasonOpen}
        onClose={() => setReasonOpen(false)}
        title="What was wrong with this return?"
        subtitle="The clip is saved flagged — pick the dispute reason for ClaimRadar"
        icon={Flag}
        width="md"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FLAG_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => {
                reasonRef.current = reason;
                setReasonOpen(false);
                void stopAndPersist();
              }}
              className="glass-soft px-4 py-3 text-left text-sm font-medium text-slate-200 transition-colors hover:border-danger-500/50 hover:bg-danger-500/10"
            >
              {reason}
            </button>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <Keyboard className="h-3.5 w-3.5" /> Tip: press <Kbd>F2</Kbd> the moment you spot the
          damage — it marks the exact second in the clip.
        </div>
      </Modal>
      <CommandBarcodesModal
        open={commandSheetOpen}
        onClose={() => setCommandSheetOpen(false)}
      />
      <CancellationWatchlistModal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
      />
      <SixAngleCaptureModal
        open={sixAngleOpen}
        onClose={() => setSixAngleOpen(false)}
        defaultAwb={parcel?.awb ?? ''}
      />
    </div>
  );
}
