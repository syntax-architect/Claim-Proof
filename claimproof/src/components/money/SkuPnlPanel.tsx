import { useMemo, useState } from 'react';
import { Calculator, FileDown, IndianRupee, Plus, Scale } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { isFeatureEnabled } from '../../config/featureFlags';
import {
  computeVolumetricAudit,
  DEFAULT_VOLUMETRIC_DIVISOR,
  VOLUMETRIC_STATUS_LABEL
} from '../../config/volumetricDivisors';
import { useI18n } from '../../lib/i18n';
import { formatPaise } from '../../lib/money';
import { computeSkuPnl } from '../../services/skuPnlService';
import { generateWeightDisputePdf } from '../../services/weightDisputePdf';
import { downloadBlob } from '../../lib/utils';
import { istDateKey } from '../../lib/dateUtils';
import { Badge, Button, Card, useToast } from '../ui';

export function SkuPnlPanel() {
  const { t } = useI18n();
  const toast = useToast();

  const canPnl = isFeatureEnabled('skuCogsPnl');
  const canVol = isFeatureEnabled('volumetricWeight');

  const skuCosts = useLiveQuery(() => db.skuCosts.toArray(), [], []) ?? [];
  const orders = useLiveQuery(() => db.orders.toArray(), [], []) ?? [];
  const claims = useLiveQuery(() => db.claims.toArray(), [], []) ?? [];

  const [sku, setSku] = useState('');
  const [cogsRs, setCogsRs] = useState('');
  const [packRs, setPackRs] = useState('');
  const [adsRs, setAdsRs] = useState('');

  // Volumetric Calculator state
  const [lenCm, setLenCm] = useState('25');
  const [widCm, setWidCm] = useState('20');
  const [heiCm, setHeiCm] = useState('10');
  const [actualG, setActualG] = useState('450');
  const [billedG, setBilledG] = useState('1200');
  const [divisor, setDivisor] = useState(String(DEFAULT_VOLUMETRIC_DIVISOR));
  const [slabRateRs, setSlabRateRs] = useState('40');

  const pnl = useMemo(() => computeSkuPnl(skuCosts, orders, claims), [skuCosts, orders, claims]);

  const volAudit = useMemo(
    () =>
      computeVolumetricAudit({
        lengthCm: Number(lenCm),
        widthCm: Number(widCm),
        heightCm: Number(heiCm),
        actualGrams: Number(actualG),
        billedGrams: Number(billedG),
        divisor: Number(divisor),
        ratePer500gPaise: Math.max(0, Math.round((Number(slabRateRs) || 0) * 100))
      }),
    [lenCm, widCm, heiCm, actualG, billedG, divisor, slabRateRs]
  );

  if (!canPnl && !canVol) return null;

  const saveSkuCost = async () => {
    const cleanSku = sku.trim().toUpperCase();
    if (!cleanSku) {
      toast.warn(t('pnl.missingSku'));
      return;
    }
    const cogsPaise = Math.max(0, Math.round((Number(cogsRs) || 0) * 100));
    const packagingPaise = Math.max(0, Math.round((Number(packRs) || 0) * 100));
    const adsPaise = Math.max(0, Math.round((Number(adsRs) || 0) * 100));
    await db.skuCosts.put({
      sku: cleanSku,
      cogsPaise,
      packagingPaise,
      adsPaise,
      updatedAt: Date.now()
    });
    setSku('');
    setCogsRs('');
    setPackRs('');
    setAdsRs('');
    toast.success(t('pnl.saved'), cleanSku);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {canPnl && (
        <Card className="space-y-4 p-5" data-testid="sku-pnl-panel">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-proof-400" />
              <h3 className="text-sm font-semibold text-white">{t('pnl.title')}</h3>
            </div>
            <Badge tone="mono">{formatPaise(pnl.totalNetProfitPaise)}</Badge>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <input
              type="text"
              value={sku}
              onChange={(e) => setSku(e.target.value.toUpperCase())}
              placeholder="SKU"
              className="rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
            />
            <input
              type="number"
              min={0}
              value={cogsRs}
              onChange={(e) => setCogsRs(e.target.value)}
              placeholder="COGS ₹"
              className="rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="number"
              min={0}
              value={packRs}
              onChange={(e) => setPackRs(e.target.value)}
              placeholder="Pack ₹"
              className="rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="number"
              min={0}
              value={adsRs}
              onChange={(e) => setAdsRs(e.target.value)}
              placeholder="Ads ₹"
              className="rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <Button
              variant="secondary"
              size="sm"
              icon={Plus}
              onClick={() => void saveSkuCost()}
              data-testid="pnl-save-btn"
            >
              {t('common.save')}
            </Button>
          </div>

          {pnl.rows.length > 0 && (
            <div className="max-h-48 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-slate-500">
                    <th className="py-1.5">SKU</th>
                    <th className="py-1.5 text-right">Units</th>
                    <th className="py-1.5 text-right">Rev</th>
                    <th className="py-1.5 text-right">Net</th>
                    <th className="py-1.5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-slate-200">
                  {pnl.rows.slice(0, 8).map((r) => (
                    <tr key={r.sku}>
                      <td className="py-1.5 font-mono">{r.sku}</td>
                      <td className="py-1.5 text-right font-mono">{r.unitsSold}</td>
                      <td className="py-1.5 text-right font-mono">
                        {formatPaise(r.grossRevenuePaise)}
                      </td>
                      <td className="py-1.5 text-right font-mono">
                        {formatPaise(r.netProfitPaise)}
                      </td>
                      <td className="py-1.5 text-right font-mono">
                        {r.marginPct !== null ? `${r.marginPct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {canVol && (
        <Card className="space-y-3 p-5" data-testid="volumetric-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-proof-400" />
              <h3 className="text-sm font-semibold text-white">{t('volumetric.title')}</h3>
            </div>
            <Badge tone="warn">{VOLUMETRIC_STATUS_LABEL}</Badge>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <label className="text-slate-400">
              L (cm)
              <input
                type="number"
                value={lenCm}
                onChange={(e) => setLenCm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              W (cm)
              <input
                type="number"
                value={widCm}
                onChange={(e) => setWidCm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              H (cm)
              <input
                type="number"
                value={heiCm}
                onChange={(e) => setHeiCm(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              Actual (g)
              <input
                type="number"
                value={actualG}
                onChange={(e) => setActualG(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              Billed (g)
              <input
                type="number"
                value={billedG}
                onChange={(e) => setBilledG(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-ink-900 px-2 py-1 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              Divisor / Slab ₹
              <div className="mt-1 flex gap-1">
                <input
                  type="number"
                  value={divisor}
                  onChange={(e) => setDivisor(e.target.value)}
                  className="w-1/2 rounded-lg border border-line bg-ink-900 px-1.5 py-1 text-xs text-slate-100"
                />
                <input
                  type="number"
                  value={slabRateRs}
                  onChange={(e) => setSlabRateRs(e.target.value)}
                  className="w-1/2 rounded-lg border border-line bg-ink-900 px-1.5 py-1 text-xs text-slate-100"
                />
              </div>
            </label>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-ink-900/60 p-3 text-xs text-slate-200">
            <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-proof-400" />
            <div className="space-y-1">
              <div>
                Volumetric: <strong>{volAudit.volumetricGrams}g</strong> · Chargeable:{' '}
                <strong>{volAudit.chargeableGrams}g</strong>
              </div>
              <div className={volAudit.isOvercharged ? 'text-danger-300' : 'text-success-400'}>
                {volAudit.summary}
              </div>
              {volAudit.estimatedOverchargePaise > 0 && (
                <div className="font-mono font-semibold text-warn-300">
                  Est. overcharge: {formatPaise(volAudit.estimatedOverchargePaise)}
                </div>
              )}
            </div>
          </div>

          {isFeatureEnabled('weightDisputePack') && (
            <Button
              variant="secondary"
              size="sm"
              icon={FileDown}
              className="w-full"
              onClick={() => {
                void generateWeightDisputePdf({
                  awb: 'WEIGHT-AUDIT',
                  lengthCm: Number(lenCm),
                  widthCm: Number(widCm),
                  heightCm: Number(heiCm),
                  actualGrams: Number(actualG),
                  billedGrams: Number(billedG),
                  divisor: Number(divisor),
                  ratePer500gPaise: Math.max(0, Math.round((Number(slabRateRs) || 0) * 100))
                }).then((bytes) => {
                  downloadBlob(
                    new Blob([bytes as BlobPart], { type: 'application/pdf' }),
                    `Weight_Dispute_Pack_${istDateKey()}.pdf`
                  );
                  toast.success(t('volumetric.exported'));
                });
              }}
              data-testid="export-weight-dispute-btn"
            >
              {t('volumetric.exportButton')}
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
