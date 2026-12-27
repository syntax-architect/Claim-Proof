import { useMemo, useState } from 'react';
import { Download, MapPin, PackageCheck, ShieldAlert, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { isFeatureEnabled } from '../../config/featureFlags';
import { useI18n } from '../../lib/i18n';
import { downloadBlob } from '../../lib/utils';
import {
  buildRestockQueue,
  buildRestockQueueCsv,
  restockCsvFileName
} from '../../services/restockQueueService';
import { parseSkuLocationsCsv } from '../../services/skuLocationService';
import { parseRtoPincodesInput } from '../../services/rtoWatchlist';
import { Badge, Button, Card, useToast } from '../ui';

export function VaultOpsPanel() {
  const { t } = useI18n();
  const toast = useToast();

  const canRestock = isFeatureEnabled('returnRestockQueue');
  const canBins = isFeatureEnabled('skuBinLocations');
  const canRto = isFeatureEnabled('rtoPincodeWatchlist');

  const rawReturnVideos = useLiveQuery(() => db.returnVideos.toArray(), [], []);
  const rawSkuLocations = useLiveQuery(() => db.skuLocations.toArray(), [], []);
  const rawRtoPincodes = useLiveQuery(() => db.rtoPincodes.toArray(), [], []);

  const returnVideos = useMemo(
    () => (Array.isArray(rawReturnVideos) ? rawReturnVideos : []),
    [rawReturnVideos]
  );
  const skuLocations = useMemo(
    () => (Array.isArray(rawSkuLocations) ? rawSkuLocations : []),
    [rawSkuLocations]
  );
  const rtoPincodes = useMemo(
    () => (Array.isArray(rawRtoPincodes) ? rawRtoPincodes : []),
    [rawRtoPincodes]
  );

  const [pinInput, setPinInput] = useState('');

  const queue = useMemo(() => buildRestockQueue(returnVideos), [returnVideos]);

  if (!canRestock && !canBins && !canRto) return null;

  const handleBinCsv = async (file: File) => {
    const text = await file.text();
    const parsed = parseSkuLocationsCsv(text);
    if (parsed.length === 0) {
      toast.warn(t('vaultOps.binsEmpty'));
      return;
    }
    await db.skuLocations.bulkPut(parsed);
    toast.success(t('vaultOps.binsSaved'), t('vaultOps.skuCount', { count: parsed.length }));
  };

  const handleSavePins = async () => {
    const parsed = parseRtoPincodesInput(pinInput);
    if (parsed.length === 0) {
      toast.warn(t('vaultOps.rtoEmpty'));
      return;
    }
    await db.rtoPincodes.bulkPut(parsed);
    setPinInput('');
    toast.success(t('vaultOps.rtoSaved'), t('vaultOps.pincodeCount', { count: parsed.length }));
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" data-testid="vault-ops-panel">
      {canRestock && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <PackageCheck className="h-4 w-4 text-proof-400" />
              <span>{t('vaultOps.restockTitle')}</span>
            </div>
            <Badge tone="mono">{queue.total}</Badge>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg border border-success-500/30 bg-success-500/10 p-2">
              <div className="font-mono text-base font-bold text-success-400">
                {Array.isArray(queue?.restock) ? queue.restock.length : 0}
              </div>
              <div className="text-[11px] text-slate-300">{t('vaultOps.statusRestock')}</div>
            </div>
            <div className="rounded-lg border border-warn-500/30 bg-warn-500/10 p-2">
              <div className="font-mono text-base font-bold text-warn-400">
                {Array.isArray(queue?.quarantine) ? queue.quarantine.length : 0}
              </div>
              <div className="text-[11px] text-slate-300">{t('vaultOps.statusQuarantine')}</div>
            </div>
            <div className="rounded-lg border border-danger-500/30 bg-danger-500/10 p-2">
              <div className="font-mono text-base font-bold text-danger-400">
                {Array.isArray(queue?.dispute) ? queue.dispute.length : 0}
              </div>
              <div className="text-[11px] text-slate-300">{t('vaultOps.statusDispute')}</div>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={Download}
            className="w-full"
            onClick={() => {
              const csv = buildRestockQueueCsv(queue);
              downloadBlob(
                new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                restockCsvFileName()
              );
              toast.success(t('vaultOps.restockExported'));
            }}
            data-testid="export-restock-csv-btn"
          >
            {t('vaultOps.exportRestockCsv')}
          </Button>
        </Card>
      )}

      {canBins && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <MapPin className="h-4 w-4 text-proof-400" />
              <span>{t('vaultOps.binsTitle')}</span>
            </div>
            <Badge tone="mono">{skuLocations.length}</Badge>
          </div>
          <p className="text-[11px] text-slate-400">{t('vaultOps.binsHint')}</p>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-ink-850 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-proof-400/50">
            <Upload className="h-3.5 w-3.5 text-proof-400" />
            <span>{t('vaultOps.binsUpload')}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleBinCsv(f);
                e.target.value = '';
              }}
            />
          </label>
        </Card>
      )}

      {canRto && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-warn-400" />
              <span>{t('vaultOps.rtoTitle')}</span>
            </div>
            <Badge tone="warn">{rtoPincodes.length}</Badge>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={t('vaultOps.rtoPlaceholder')}
              className="min-w-0 flex-1 rounded-lg border border-line bg-ink-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
              data-testid="rto-pin-input"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleSavePins()}
              data-testid="rto-pin-save-btn"
            >
              {t('common.save')}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
