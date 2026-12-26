import { memo } from 'react';
import { isFeatureEnabled } from '../../config/featureFlags';
import { useI18n } from '../../lib/i18n';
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

      {isFeatureEnabled('weighingScale') && (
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
      )}

      {isFeatureEnabled('itemSerialSealVerify') && (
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
      )}

      {isFeatureEnabled('operatorProfiles') && operators.length > 0 && (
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
