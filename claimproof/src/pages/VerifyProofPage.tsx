import { useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  Lock,
  ShieldCheck,
  ShieldX,
  Upload,
  Video
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { formatBytes, cn } from '../lib/utils';
import { isFeatureEnabled } from '../config/featureFlags';
import { FEATURE_LABELS, PLAN_DISPLAY_NAMES } from '../config/plans';
import { usePaywall } from '../providers/PaywallProvider';
import { planHasFeature, useLicense } from '../services/licenseService';
import {
  isValidSha256Hex,
  parseVerificationCertificate,
  verifyVideoIntegrity,
  type SabootVerificationCertificate,
  type VerifyProofResult
} from '../services/integrityService';
import { Badge, Button, Card, PageHeader, useToast } from '../components/ui';

export default function VerifyProofPage() {
  const { t } = useI18n();
  const toast = useToast();
  const license = useLicense();
  const { openPaywall } = usePaywall();
  const enabled = isFeatureEnabled('sha256HashChain');
  const canGenerateHashChain = planHasFeature(license.plan, 'sha256HashChain');

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [cert, setCert] = useState<SabootVerificationCertificate | null>(null);
  const [certFileName, setCertFileName] = useState<string>('');
  const [manualHash, setManualHash] = useState<string>('');
  const [checking, setChecking] = useState<boolean>(false);
  const [result, setResult] = useState<VerifyProofResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [dragOver, setDragOver] = useState<boolean>(false);

  const handleCertFile = async (file: File) => {
    setErrorMsg('');
    setResult(null);
    let text = '';
    try {
      text = await file.text();
    } catch {
      setErrorMsg(t('verify.error.invalidCert'));
      return;
    }
    const parsed = parseVerificationCertificate(text);
    if (!parsed) {
      setErrorMsg(t('verify.error.invalidCert'));
      return;
    }
    setCert(parsed);
    setCertFileName(file.name);
    setManualHash(parsed.sha256);
    toast.success(t('verify.status.certLoaded'), parsed.awb);
  };

  const handleVideoFile = (file: File) => {
    setErrorMsg('');
    setResult(null);
    setVideoFile(file);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      if (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json') {
        await handleCertFile(file);
      } else {
        handleVideoFile(file);
      }
    }
  };

  const handleVerify = async () => {
    setErrorMsg('');
    setResult(null);
    if (!videoFile) {
      setErrorMsg(t('verify.error.missingVideo'));
      return;
    }
    const targetHash = (cert?.sha256 || manualHash).trim();
    if (!isValidSha256Hex(targetHash)) {
      setErrorMsg(t('verify.error.invalidHash'));
      return;
    }

    setChecking(true);
    try {
      const res = await verifyVideoIntegrity(videoFile, {
        sha256: targetHash,
        videoBytes: cert?.videoBytes
      });
      setResult(res);
    } catch {
      setErrorMsg(t('verify.error.verifyFailed'));
    } finally {
      setChecking(false);
    }
  };

  const handleReset = () => {
    setVideoFile(null);
    setCert(null);
    setCertFileName('');
    setManualHash('');
    setResult(null);
    setErrorMsg('');
  };

  if (!enabled) {
    return (
      <div className="space-y-6">
        <PageHeader
          icon={ShieldCheck}
          title={t('verify.title')}
          subtitle={t('verify.subtitle')}
        />
        <Card className="p-6 text-sm text-slate-300">{t('verify.disabledNotice')}</Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ShieldCheck}
        title={t('verify.title')}
        subtitle={t('verify.subtitle')}
        kicker="SHA-256"
      />

      {!canGenerateHashChain && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-proof-500/30 bg-proof-500/8 px-4 py-3 text-xs text-slate-200"
          data-testid="verify-pro-banner"
        >
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 shrink-0 text-proof-400" aria-hidden="true" />
            <span>
              {t('tier.lockedFeatureReason', {
                feature: FEATURE_LABELS.sha256HashChain,
                plan: PLAN_DISPLAY_NAMES.claimradar
              })}{' '}
              Existing certificates can always be verified free offline below.
            </span>
          </div>
          <Button
            variant="secondary"
            size="xs"
            icon={Lock}
            onClick={() =>
              openPaywall({
                plan: 'claimradar',
                reason: t('tier.lockedFeatureReason', {
                  feature: FEATURE_LABELS.sha256HashChain,
                  plan: PLAN_DISPLAY_NAMES.claimradar
                }),
                scope: 'claimRadar'
              })
            }
          >
            {t('tier.upgradeButton', { plan: PLAN_DISPLAY_NAMES.claimradar })}
          </Button>
        </div>
      )}

      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Badge tone="proof">{t('verify.badge.zeroUpload')}</Badge>
            <span>{t('verify.privacyNote')}</span>
          </div>
          {(videoFile || cert || manualHash || result) && (
            <Button variant="ghost" size="sm" onClick={handleReset}>
              {t('common.clear')}
            </Button>
          )}
        </div>

        <div
          role="region"
          aria-label={t('verify.dropTitle')}
          tabIndex={0}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => void handleDrop(e)}
          className={cn(
            'rounded-2xl border-2 border-dashed p-6 text-center transition-colors',
            dragOver
              ? 'border-proof-400 bg-proof-500/10'
              : 'border-line bg-ink-900/40 hover:border-proof-400/50'
          )}
        >
          <Upload className="mx-auto mb-3 h-8 w-8 text-proof-400" />
          <p className="text-sm font-medium text-slate-200">{t('verify.dropTitle')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('verify.dropHint')}</p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <label className="cursor-pointer rounded-xl border border-line bg-ink-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-proof-400/60">
              <span className="inline-flex items-center gap-2">
                <Video className="h-4 w-4 text-proof-400" />
                {videoFile ? videoFile.name : t('verify.pickVideo')}
              </span>
              <input
                type="file"
                accept="video/*,.mp4,.webm,.avi,.mov"
                className="sr-only"
                data-testid="verify-video-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleVideoFile(f);
                }}
              />
            </label>

            <label className="cursor-pointer rounded-xl border border-line bg-ink-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-proof-400/60">
              <span className="inline-flex items-center gap-2">
                <FileJson className="h-4 w-4 text-proof-400" />
                {certFileName || t('verify.pickCert')}
              </span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                data-testid="verify-cert-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleCertFile(f);
                }}
              />
            </label>
          </div>

          {videoFile && (
            <p className="mt-3 text-xs text-slate-400">
              {videoFile.name} · {formatBytes(videoFile.size)}
            </p>
          )}
        </div>

        <div className="mt-5 space-y-2">
          <label
            htmlFor="expected-sha256"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-400"
          >
            {t('verify.expectedHashLabel')}
          </label>
          <input
            id="expected-sha256"
            type="text"
            value={manualHash}
            onChange={(e) => {
              setManualHash(e.target.value);
              if (cert && e.target.value.trim().toLowerCase() !== cert.sha256.toLowerCase()) {
                setCert(null);
                setCertFileName('');
              }
              setResult(null);
              setErrorMsg('');
            }}
            placeholder={t('verify.expectedHashPlaceholder')}
            className="w-full rounded-xl border border-line bg-ink-900 px-3 py-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-proof-400 focus:outline-none"
          />
        </div>

        {cert && (
          <div className="mt-4 rounded-xl border border-proof-400/30 bg-proof-500/5 p-3 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong className="text-slate-100">AWB:</strong> {cert.awb}
              </span>
              {cert.orderId && (
                <span>
                  <strong className="text-slate-100">Order:</strong> {cert.orderId}
                </span>
              )}
              <span>
                <strong className="text-slate-100">Recorded:</strong>{' '}
                {cert.recordedAtIST || '—'}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Chain: {cert.prevHash.slice(0, 12)}
                {cert.prevHash.length > 12 ? '…' : ''}
              </span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-danger-500/40 bg-danger-500/10 p-3 text-xs text-danger-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <Button
            className="w-full sm:w-auto"
            onClick={() => void handleVerify()}
            disabled={checking || !videoFile}
            data-testid="verify-run-btn"
          >
            <ShieldCheck className="h-4 w-4" />
            {checking ? t('verify.checking') : t('verify.runButton')}
          </Button>
        </div>
      </Card>

      {result && (
        <Card
          className={cn(
            'p-5 sm:p-6',
            result.valid
              ? 'border-success-500/40 bg-success-500/5'
              : 'border-danger-500/40 bg-danger-500/5'
          )}
          data-testid="verify-result"
        >
          <div className="flex items-start gap-3">
            {result.valid ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-success-400" />
            ) : (
              <ShieldX className="mt-0.5 h-6 w-6 shrink-0 text-danger-400" />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <h3 className="text-base font-semibold text-slate-100">
                {result.valid ? t('verify.result.authentic') : t('verify.result.tampered')}
              </h3>
              <p className="text-xs text-slate-300">
                {result.valid ? t('verify.result.authenticDesc') : t('verify.result.tamperedDesc')}
              </p>

              <div className="space-y-1 rounded-xl border border-line bg-ink-900/60 p-3 font-mono text-[11px] text-slate-300 break-all">
                <div>
                  <span className="text-slate-500">Computed: </span>
                  {result.computedHash || '—'}
                </div>
                <div>
                  <span className="text-slate-500">Expected: </span>
                  {result.expectedHash || '—'}
                </div>
                <div>
                  <span className="text-slate-500">Checked: </span>
                  {result.checkedAtIST}
                </div>
              </div>

              {result.mismatches.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-danger-200">
                  {result.mismatches.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
