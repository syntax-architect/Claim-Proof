import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  FileSpreadsheet,
  Plus,
  ShieldAlert,
  TrendingUp,
  Upload
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { isFeatureEnabled } from '../../config/featureFlags';
import { useI18n } from '../../lib/i18n';
import { formatPaise } from '../../lib/money';
import {
  parseSettlementCsv,
  reconcileSettlements,
  type ReconciliationFinding,
  type ReconciliationSummary
} from '../../services/settlementReconciliation';
import { computeRiskAnalytics } from '../../services/riskAnalytics';
import { parseD2cOrderCsv } from '../../services/csvOrderImport';
import { Badge, Button, Card, Segmented, useToast } from '../ui';
import type { Marketplace } from '../../types';

type CenterTab = 'reconcile' | 'risk' | 'import';

export function CommandCenterPanel() {
  const { t } = useI18n();
  const toast = useToast();

  const canReconcile = isFeatureEnabled('settlementReconciliation');
  const canRisk = isFeatureEnabled('riskAnalytics');
  const canImport = isFeatureEnabled('csvOrderImport');

  const rawOrders = useLiveQuery(() => db.orders.toArray(), [], []);
  const rawRecordings = useLiveQuery(() => db.recordings.toArray(), [], []);
  const rawClaims = useLiveQuery(() => db.claims.toArray(), [], []);
  const orders = useMemo(() => (Array.isArray(rawOrders) ? rawOrders : []), [rawOrders]);
  const recordings = useMemo(
    () => (Array.isArray(rawRecordings) ? rawRecordings : []),
    [rawRecordings]
  );
  const claims = useMemo(() => (Array.isArray(rawClaims) ? rawClaims : []), [rawClaims]);

  const availableTabs: { value: CenterTab; label: string }[] = [];
  if (canReconcile) availableTabs.push({ value: 'reconcile', label: t('phase3.tab.reconcile') });
  if (canRisk) availableTabs.push({ value: 'risk', label: t('phase3.tab.risk') });
  if (canImport) availableTabs.push({ value: 'import', label: t('phase3.tab.import') });

  const [tab, setTab] = useState<CenterTab>(availableTabs[0]?.value ?? 'reconcile');
  const [summary, setSummary] = useState<ReconciliationSummary | null>(null);
  const [csvWarnings, setCsvWarnings] = useState<string[]>([]);
  const [importSummary, setImportSummary] = useState<{
    imported: number;
    skipped: number;
    warnings: string[];
  } | null>(null);

  const riskReport = useMemo(
    () => (canRisk ? computeRiskAnalytics(recordings, claims) : null),
    [canRisk, recordings, claims]
  );

  if (availableTabs.length === 0) return null;

  const handleSettlementUpload = async (file: File) => {
    setSummary(null);
    setCsvWarnings([]);
    try {
      const text = await file.text();
      const parsed = parseSettlementCsv(text);
      setCsvWarnings(parsed.warnings);
      if (parsed.rows.length === 0) {
        toast.warn(t('phase3.reconcile.noRows'));
        return;
      }
      const res = reconcileSettlements(parsed.rows, orders, recordings, claims);
      setSummary(res);
      toast.success(
        t('phase3.reconcile.done'),
        t('phase3.reconcile.discrepancyCount', { count: res.findings.length })
      );
    } catch {
      toast.error(t('phase3.reconcile.error'));
    }
  };

  const pushFindingToClaimRadar = async (finding: ReconciliationFinding) => {
    try {
      const exists = await db.claims.where('awb').equals(finding.awb).count();
      if (exists > 0) {
        toast.info(t('phase3.reconcile.alreadyClaimed'));
        return;
      }
      const now = Date.now();
      await db.claims.add({
        awb: finding.awb,
        orderId: finding.orderId || finding.awb,
        marketplace: (finding.marketplace as Marketplace) || 'Unknown',
        courier: 'Unknown',
        sku: finding.sku || '—',
        qty: 1,
        flagReason: 'Other',
        notes: `[Settlement Audit] ${finding.detail}`,
        returnScanAt: now,
        deadlineAt: now + 72 * 60 * 60 * 1000,
        status: 'not_filed',
        amountClaimedPaise: finding.gapPaise,
        amountRecoveredPaise: 0,
        auditTrail: []
      });
      toast.success(t('phase3.reconcile.pushed'), finding.awb);
    } catch {
      toast.error(t('phase3.reconcile.pushError'));
    }
  };

  const handleOrderCsvUpload = async (file: File) => {
    setImportSummary(null);
    try {
      const text = await file.text();
      const parsed = parseD2cOrderCsv(text, file.name);
      if (parsed.orders.length > 0) {
        await db.orders.bulkAdd(parsed.orders);
      }
      setImportSummary({
        imported: parsed.orders.length,
        skipped: parsed.skippedCount,
        warnings: parsed.warnings
      });
      if (parsed.orders.length > 0) {
        toast.success(
          t('phase3.import.done'),
          t('phase3.import.ordersLoaded', { count: parsed.orders.length })
        );
      } else {
        toast.warn(t('phase3.import.noRows'));
      }
    } catch {
      toast.error(t('phase3.import.error'));
    }
  };

  return (
    <Card className="space-y-4 p-5" data-testid="command-center-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-white">{t('phase3.title')}</h2>
          <p className="text-xs text-slate-400">{t('phase3.subtitle')}</p>
        </div>
        <Segmented<CenterTab>
          options={availableTabs}
          value={tab}
          onChange={setTab}
        />
      </div>

      {/* Settlement CSV Reconciliation */}
      {tab === 'reconcile' && canReconcile && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-ink-900/40 p-4">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-5 w-5 text-proof-400" />
              <div className="text-xs">
                <div className="font-semibold text-slate-100">{t('phase3.reconcile.uploadTitle')}</div>
                <div className="text-slate-400">{t('phase3.reconcile.uploadHint')}</div>
              </div>
            </div>
            <label className="cursor-pointer rounded-xl border border-proof-400/40 bg-proof-500/10 px-4 py-2 text-xs font-semibold text-proof-300 hover:bg-proof-500/20">
              <span className="inline-flex items-center gap-2">
                <Upload className="h-3.5 w-3.5" />
                {t('phase3.reconcile.uploadButton')}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                data-testid="settlement-csv-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleSettlementUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {csvWarnings.length > 0 && (
            <div className="rounded-lg border border-warn-500/30 bg-warn-500/10 p-3 text-xs text-warn-200">
              {csvWarnings.slice(0, 4).map((w, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {summary && (
            <div className="space-y-3" data-testid="settlement-summary">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-line bg-ink-900/60 p-3">
                  <div className="text-[10px] uppercase text-slate-500">
                    {t('phase3.reconcile.rowsParsed')}
                  </div>
                  <div className="font-mono text-lg font-bold text-white">{summary.totalRows}</div>
                </div>
                <div className="rounded-xl border border-line bg-ink-900/60 p-3">
                  <div className="text-[10px] uppercase text-slate-500">
                    {t('phase3.reconcile.matchedOrders')}
                  </div>
                  <div className="font-mono text-lg font-bold text-success-400">
                    {summary.matchedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-ink-900/60 p-3">
                  <div className="text-[10px] uppercase text-slate-500">
                    {t('phase3.reconcile.totalSettled')}
                  </div>
                  <div className="font-mono text-lg font-bold text-white">
                    {formatPaise(summary.totalSettledPaise)}
                  </div>
                </div>
                <div className="rounded-xl border border-line bg-ink-900/60 p-3">
                  <div className="text-[10px] uppercase text-slate-500">
                    {t('phase3.reconcile.flaggedGap')}
                  </div>
                  <div className="font-mono text-lg font-bold text-danger-400">
                    {formatPaise(summary.totalGapPaise)}
                  </div>
                </div>
              </div>

              {summary.findings.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-slate-500">
                        <th className="py-2">{t('phase3.reconcile.colAwb')}</th>
                        <th className="py-2">{t('phase3.reconcile.colType')}</th>
                        <th className="py-2">{t('phase3.reconcile.colDetail')}</th>
                        <th className="py-2 text-right">{t('phase3.reconcile.colGap')}</th>
                        <th className="py-2 text-right">{t('phase3.reconcile.colAction')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60 text-slate-200">
                      {summary.findings.map((f) => (
                        <tr key={f.id}>
                          <td className="py-2 font-mono font-semibold">{f.awb}</td>
                          <td className="py-2">
                            <Badge tone="danger">{f.type.replace(/_/g, ' ')}</Badge>
                          </td>
                          <td className="py-2 text-slate-300">{f.detail}</td>
                          <td className="py-2 text-right font-mono text-danger-300">
                            {formatPaise(f.gapPaise)}
                          </td>
                          <td className="py-2 text-right">
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={Plus}
                              onClick={() => void pushFindingToClaimRadar(f)}
                            >
                              {t('phase3.reconcile.claimButton')}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* High-Return SKU & Courier Risk Analytics */}
      {tab === 'risk' && canRisk && riskReport && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="risk-analytics-grid">
          <div className="space-y-2 rounded-xl border border-line bg-ink-900/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <ShieldAlert className="h-4 w-4 text-danger-400" />
              <span>{t('phase3.risk.skuTitle')}</span>
            </div>
            {riskReport.topRiskSkus.length === 0 ? (
              <p className="text-xs text-slate-400">{t('phase3.risk.empty')}</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-slate-500">
                    <th className="py-1.5">{t('phase3.risk.colSku')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colClaims')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colRate')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colClaimed')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-slate-200">
                  {riskReport.topRiskSkus.map((s) => (
                    <tr key={s.sku}>
                      <td className="py-1.5 font-mono">{s.sku}</td>
                      <td className="py-1.5 text-right font-mono">{s.claims}</td>
                      <td className="py-1.5 text-right font-mono">{s.claimRatePct}%</td>
                      <td className="py-1.5 text-right font-mono">
                        {formatPaise(s.totalClaimedPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-ink-900/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <TrendingUp className="h-4 w-4 text-warn-400" />
              <span>{t('phase3.risk.courierTitle')}</span>
            </div>
            {riskReport.courierLeaderboard.length === 0 ? (
              <p className="text-xs text-slate-400">{t('phase3.risk.empty')}</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-slate-500">
                    <th className="py-1.5">{t('phase3.risk.colCourier')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colDispatches')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colClaims')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colWeightDiff')}</th>
                    <th className="py-1.5 text-right">{t('phase3.risk.colSealDiff')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 text-slate-200">
                  {riskReport.courierLeaderboard.map((c) => (
                    <tr key={c.courier}>
                      <td className="py-1.5 font-medium">{c.courier}</td>
                      <td className="py-1.5 text-right font-mono">{c.dispatches}</td>
                      <td className="py-1.5 text-right font-mono">{c.claims}</td>
                      <td className="py-1.5 text-right font-mono">{c.weightMismatches}</td>
                      <td className="py-1.5 text-right font-mono">{c.sealMismatches}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* D2C / Shopify / WooCommerce CSV Order Import */}
      {tab === 'import' && canImport && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-ink-900/40 p-4">
            <div className="text-xs">
              <div className="font-semibold text-slate-100">{t('phase3.import.uploadTitle')}</div>
              <div className="text-slate-400">{t('phase3.import.uploadHint')}</div>
            </div>
            <label className="cursor-pointer rounded-xl border border-proof-400/40 bg-proof-500/10 px-4 py-2 text-xs font-semibold text-proof-300 hover:bg-proof-500/20">
              <span className="inline-flex items-center gap-2">
                <Upload className="h-3.5 w-3.5" />
                {t('phase3.import.uploadButton')}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                data-testid="d2c-csv-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleOrderCsvUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {importSummary && (
            <div className="rounded-xl border border-success-500/30 bg-success-500/10 p-3 text-xs text-slate-200">
              {importSummary.skipped > 0
                ? t('phase3.import.summarySkipped', {
                    count: importSummary.imported,
                    skipped: importSummary.skipped
                  })
                : t('phase3.import.summary', { count: importSummary.imported })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
