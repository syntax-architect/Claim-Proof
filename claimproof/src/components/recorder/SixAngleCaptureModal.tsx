import { useEffect, useRef, useState } from 'react';
import { Camera, FileDown, Grid3x3, Lock, Upload } from 'lucide-react';
import { FEATURE_LABELS, PLAN_DISPLAY_NAMES } from '../../config/plans';
import { useI18n } from '../../lib/i18n';
import { downloadBlob } from '../../lib/utils';
import { usePaywall } from '../../providers/PaywallProvider';
import { FeatureLockedError, planHasFeature, useLicense } from '../../services/licenseService';
import {
  SIX_ANGLE_SLOTS,
  stitchSixAngleSheet,
  type AngleSlotId
} from '../../services/sixAngleCapture';
import { Badge, Button, Modal, useToast } from '../ui';

export function SixAngleCaptureModal({
  open,
  onClose,
  defaultAwb = ''
}: {
  open: boolean;
  onClose: () => void;
  defaultAwb?: string;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const license = useLicense();
  const { openPaywall } = usePaywall();
  const canUse = planHasFeature(license.plan, 'sixAngleCapture');
  const [awb, setAwb] = useState(defaultAwb);
  const [photos, setPhotos] = useState<Partial<Record<AngleSlotId, Blob>>>({});
  const [previews, setPreviews] = useState<Partial<Record<AngleSlotId, string>>>({});
  const [busy, setBusy] = useState(false);
  const previewsRef = useRef<Partial<Record<AngleSlotId, string>>>({});
  previewsRef.current = previews;

  // Reset photos & revoke object URLs when modal closes; sync defaultAwb on open
  useEffect(() => {
    if (open) {
      if (defaultAwb) setAwb(defaultAwb);
      return;
    }
    const current = previewsRef.current;
    Object.values(current).forEach((url) => {
      if (url) URL.revokeObjectURL(url);
    });
    if (Object.keys(current).length > 0) {
      setPreviews({});
    }
    setPhotos({});
  }, [open, defaultAwb]);

  useEffect(() => {
    return () => {
      Object.values(previewsRef.current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, []);

  const count = Object.keys(photos).length;

  const setSlotBlob = (slotId: AngleSlotId, blob: Blob) => {
    setPhotos((prev) => ({ ...prev, [slotId]: blob }));
    setPreviews((prev) => {
      if (prev[slotId]) URL.revokeObjectURL(prev[slotId]!);
      return { ...prev, [slotId]: URL.createObjectURL(blob) };
    });
  };

  const openLockedPaywall = (reason?: string) => {
    openPaywall({
      plan: 'claimradar',
      reason:
        reason ??
        t('tier.lockedFeatureReason', {
          feature: FEATURE_LABELS.sixAngleCapture,
          plan: PLAN_DISPLAY_NAMES.claimradar
        }),
      scope: 'claimRadar'
    });
  };

  const handleExport = async () => {
    if (!canUse) {
      openLockedPaywall();
      return;
    }
    if (count === 0) {
      toast.warn(t('sixAngle.empty'));
      return;
    }
    setBusy(true);
    try {
      const sheet = await stitchSixAngleSheet(awb.trim().toUpperCase() || 'PARCEL', photos);
      if (!sheet) {
        toast.error(t('sixAngle.failed'));
        return;
      }
      const name = `6Angle_Proof_${(awb.trim() || 'PARCEL').toUpperCase()}.png`;
      downloadBlob(sheet, name);
      toast.success(t('sixAngle.exported'), name);
    } catch (err) {
      if (err instanceof FeatureLockedError) {
        openPaywall({ plan: err.requiredPlan, reason: err.message, scope: 'claimRadar' });
        return;
      }
      toast.error(t('sixAngle.failed'), err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('sixAngle.title')}
      subtitle={t('sixAngle.subtitle')}
      icon={Grid3x3}
      width="lg"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Badge tone="mono">{count}/6</Badge>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t('common.close')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={canUse ? FileDown : Lock}
              disabled={canUse && (busy || count === 0)}
              onClick={() => void handleExport()}
              data-testid="six-angle-export-btn"
            >
              {canUse
                ? t('sixAngle.exportButton')
                : t('tier.upgradeButton', { plan: PLAN_DISPLAY_NAMES.claimradar })}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {!canUse && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-proof-500/40 bg-proof-500/10 p-3 text-xs text-slate-200">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-proof-400" aria-hidden="true" />
              <span>
                {t('tier.lockedFeatureReason', {
                  feature: FEATURE_LABELS.sixAngleCapture,
                  plan: PLAN_DISPLAY_NAMES.claimradar
                })}
              </span>
            </div>
            <Button variant="primary" size="xs" icon={Lock} onClick={() => openLockedPaywall()}>
              {t('tier.upgradeButton', { plan: PLAN_DISPLAY_NAMES.claimradar })}
            </Button>
          </div>
        )}
        <input
          type="text"
          value={awb}
          onChange={(e) => setAwb(e.target.value.toUpperCase())}
          placeholder="AWB Number"
          className="w-full rounded-lg border border-line bg-ink-900 px-3 py-2 font-mono text-xs text-slate-100"
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="six-angle-grid">
          {SIX_ANGLE_SLOTS.map((slot) => (
            <label
              key={slot.id}
              className="group relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-ink-900/60 hover:border-proof-400/60"
            >
              {previews[slot.id] ? (
                <img
                  src={previews[slot.id]}
                  alt={slot.label}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1 p-2 text-center text-[11px] text-slate-400">
                  <Camera className="h-5 w-5 text-proof-400" />
                  <span className="font-semibold text-slate-200">
                    {slot.order}. {slot.label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <Upload className="h-3 w-3" /> Upload / Snap
                  </span>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setSlotBlob(slot.id, f);
                  e.target.value = '';
                }}
              />
            </label>
          ))}
        </div>
      </div>
    </Modal>
  );
}
