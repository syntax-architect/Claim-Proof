import { memo } from 'react';
import { Lock } from 'lucide-react';
import { isFeatureEnabled } from '../../config/featureFlags';
import { FEATURE_LABELS, PLAN_DISPLAY_NAMES } from '../../config/plans';
import { useI18n } from '../../lib/i18n';
import { usePaywall } from '../../providers/PaywallProvider';
import { planHasFeature, useLicense } from '../../services/licenseService';
import { compareSealIds } from '../../services/packingVerification';
import { Badge, Button, Card } from '../ui';
import type { ItemScanEntry, RecordingMeta } from '../../types';

export interface OperatorOption {
  id?: number;
  name: string;
  role: string;
}

export interface ForensicsPanelProps {
  weightGrams: string;
  onWeightChange: (val: string) => void;
  scaleConnected: boolean;
  onToggleScale: () => void;
  sealId: string;
  onSealChange: (val: string) => void;
  returnMode: boolean;
  linkedDispatch: RecordingMeta | null;
  itemScanInput: string;
  onItemScanInputChange: (val: string) => void;
  onAddItemScan: () => void;
  itemScans: ItemScanEntry[];
  operators: OperatorOption[];
  activeOperatorId: number | '';
  onOperatorChange: (val: number | '') => void;
}

export const ForensicsPanel = memo(function ForensicsPanel({
  weightGrams,
  onWeightChange,
  scaleConnected,
  onToggleScale,
  sealId,
  onSealChange,
  returnMode,
  linkedDispatch,
  itemScanInput,
  onItemScanInputChange,
  onAddItemScan,
  itemScans,
  operators,
  activeOperatorId,
  onOperatorChange
}: ForensicsPanelProps) {
  const { t } = useI18n();
  const license = useLicense();
  const { openPaywall } = usePaywall();
  const canScale = planHasFeature(license.plan, 'weighingScale');
  const canSeal = planHasFeature(license.plan, 'itemSerialSealVerify');
  const canOperators = planHasFeature(license.plan, 'operatorProfiles');

  if (
    !isFeatureEnabled('weighingScale') &&
    !isFeatureEnabled('itemSerialSealVerify') &&
    !isFeatureEnabled('operatorProfiles')
  ) {
    return null;
  }

  return (
    <Card className="space-y-3 p-4" data-testid="capture-details-panel">
      <div className="font-display text-sm font-bold text-white">{t('captureDetails.title')}</div>

      {isFeatureEnabled('weighingScale') &&
        (canScale ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{t('captureDetails.weightLabel')}</span>
              <button
                type="button"
                onClick={onToggleScale}
                className="text-[10px] font-semibold text-proof-300 hover:underline"
              >
                {scaleConnected
                  ? t('captureDetails.scaleDisconnect')
                  : t('captureDetails.scaleConnect')}
              </button>
            </div>
            <input
              type="number"
              min={0}
              max={500000}
              value={weightGrams}
              onChange={(e) => onWeightChange(e.target.value)}
              placeholder="e.g. 420"
              className="w-full rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
              data-testid="capture-weight-input"
            />
          </div>
        ) : (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ink-900/60 px-3 py-2 text-[11px]"
            data-testid="weighing-scale-locked"
          >
            <div className="flex items-center gap-2 text-slate-300">
              <Lock className="h-3.5 w-3.5 shrink-0 text-proof-400" aria-hidden="true" />
              <span>{t('captureDetails.weightLabel')}</span>
            </div>
            <Button
              variant="secondary"
              size="xs"
              icon={Lock}
              onClick={() =>
                openPaywall({
                  plan: 'warehouse',
                  reason: t('tier.lockedFeatureReason', {
                    feature: FEATURE_LABELS.weighingScale,
                    plan: PLAN_DISPLAY_NAMES.warehouse
                  }),
                  scope: 'recordings'
                })
              }
            >
              {t('tier.lockedBadge', { plan: PLAN_DISPLAY_NAMES.warehouse })}
            </Button>
          </div>
        ))}

      {isFeatureEnabled('itemSerialSealVerify') &&
        (canSeal ? (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>{t('captureDetails.sealLabel')}</span>
                {returnMode && linkedDispatch?.sealId && sealId.trim() && (
                  <Badge
                    tone={
                      compareSealIds(linkedDispatch.sealId, sealId) === 'match' ? 'proof' : 'danger'
                    }
                  >
                    {compareSealIds(linkedDispatch.sealId, sealId).toUpperCase()}
                  </Badge>
                )}
              </div>
              <input
                type="text"
                value={sealId}
                onChange={(e) => onSealChange(e.target.value.toUpperCase())}
                placeholder="e.g. BAG-88412"
                className="w-full rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
                data-testid="capture-seal-input"
              />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-slate-400">{t('captureDetails.itemScanLabel')}</span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={itemScanInput}
                  onChange={(e) => onItemScanInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onAddItemScan();
                    }
                  }}
                  placeholder="SKU / IMEI / Serial"
                  className="min-w-0 flex-1 rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
                />
                <Button variant="secondary" size="xs" onClick={onAddItemScan}>
                  +
                </Button>
              </div>
              {itemScans.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {itemScans.map((entry, idx) => (
                    <Badge key={`${entry.code}-${idx}`} tone="mono">
                      {entry.kind.toUpperCase()}: {entry.code}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ink-900/60 px-3 py-2 text-[11px]"
            data-testid="serial-seal-locked"
          >
            <div className="flex items-center gap-2 text-slate-300">
              <Lock className="h-3.5 w-3.5 shrink-0 text-proof-400" aria-hidden="true" />
              <span>{t('captureDetails.sealLabel')}</span>
            </div>
            <Button
              variant="secondary"
              size="xs"
              icon={Lock}
              onClick={() =>
                openPaywall({
                  plan: 'warehouse',
                  reason: t('tier.lockedFeatureReason', {
                    feature: FEATURE_LABELS.itemSerialSealVerify,
                    plan: PLAN_DISPLAY_NAMES.warehouse
                  }),
                  scope: 'recordings'
                })
              }
            >
              {t('tier.lockedBadge', { plan: PLAN_DISPLAY_NAMES.warehouse })}
            </Button>
          </div>
        ))}

      {isFeatureEnabled('operatorProfiles') && canOperators && operators.length > 0 && (
        <div className="space-y-1">
          <span className="text-[11px] text-slate-400">{t('captureDetails.operatorLabel')}</span>
          <select
            value={activeOperatorId}
            onChange={(e) => onOperatorChange(e.target.value ? Number(e.target.value) : '')}
            className="w-full rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 text-xs text-slate-100"
          >
            <option value="">{t('captureDetails.operatorNone')}</option>
            {operators.map((op) => (
              <option key={op.id} value={op.id}>
                {op.name} ({op.role})
              </option>
            ))}
          </select>
        </div>
      )}
    </Card>
  );
});
