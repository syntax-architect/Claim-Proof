import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  BadgeIndianRupee,
  Database,
  Download,
  FileText,
  FolderArchive,
  Play,
  Search,
  Trash2,
  Undo2,
  Users,
  Video,
  Wrench,
  X
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { csvCell, downloadBlob, formatBytes, formatRupees, truncate } from '../lib/utils';
import { formatIST, formatISTShort } from '../lib/dateUtils';
import { recordingTypeLabel } from '../lib/claimRules';
import { photoCollageFileName, vaultSubPath, videoFileName } from '../lib/vaultPaths';
import { useI18n } from '../lib/i18n';
import { StorageProtectionCard } from '../components/settings/StorageProtectionCard';
import { loadRecordingMedia } from '../services/mediaLibrary';
import {
  connectVault,
  getVaultStatus,
  revealAwbFolder,
  type VaultStatus
} from '../services/vaultWriter';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingSkeleton,
  Modal,
  PageHeader,
  Segmented,
  StatCard,
  Stagger,
  StaggerItem,
  useToast
} from '../components/ui';
import { isFeatureEnabled } from '../config/featureFlags';
import { OperatorKpiPanel } from '../components/vault/OperatorKpiPanel';
import { VaultOpsPanel } from '../components/vault/VaultOpsPanel';
import { SectionGroup } from '../components/ui/SectionGroup';
import { FeatureGate } from '../components/ui/FeatureGate';
import { assertPlanFeature, FeatureLockedError } from '../services/licenseService';
import { usePaywall } from '../providers/PaywallProvider';
import { buildSessionAuditCsv, buildSessionAuditFileName } from '../services/sessionAuditLog';
import type { RecordingMeta, StoredOrder } from '../types';
import { cn } from '../lib/utils';

export function RecordingPlayer({
  recording,
  onClose
}: {
  recording: RecordingMeta | null;
  onClose: () => void;
}) {
  const toast = useToast();

  const recId = recording?.id;

  const mediaState = useLiveQuery(
    () => (recId === undefined ? Promise.resolve(null) : loadRecordingMedia(recId)),
    [recId]
  );

  const resolved = mediaState;
  const loadingMedia = mediaState === undefined;

  // Revoke object URLs when clip changes or player closes to prevent RAM leaks.
  useEffect(() => {
    const vUrl = resolved?.videoUrl;
    const pUrl = resolved?.photoUrl;
    return () => {
      if (vUrl) URL.revokeObjectURL(vUrl);
      if (pUrl) URL.revokeObjectURL(pUrl);
    };
  }, [resolved?.videoUrl, resolved?.photoUrl]);

  if (!recording) return null;

  return (
    <Modal
      open={!!recording}
      onClose={onClose}
      title={`${recordingTypeLabel(recording.type)} — ${recording.awb}`}
      subtitle={`${formatIST(recording.startedAt)} · ${recording.durationSec}s · ${formatBytes(recording.videoBytes)}`}
      icon={Video}
      width="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 truncate font-mono text-[11px] text-slate-500">
            {vaultSubPath(recording.type, recording.startedAt, recording.awb)}/
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={FolderArchive}
              onClick={() =>
                void revealAwbFolder(recording.awb, recording.type, recording.startedAt).then(
                  (ok) => {
                    if (!ok)
                      toast.warn(
                        'Vault folder not reachable',
                        'Connect the vault in Settings first.'
                      );
                  }
                )
              }
            >
              Open folder
            </Button>
            <Button variant="primary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <Badge tone="proof">UNCUT VIDEO</Badge>
            {recording.demo && <Badge tone="warn">DEMO CAMERA</Badge>}
          </div>
          <div className="glass-soft overflow-hidden">
            {loadingMedia ? (
              <LoadingSkeleton
                variant="rect"
                className="h-56 w-full"
                ariaLabel="Loading video from vault…"
              />
            ) : resolved?.videoUrl ? (
              <video
                key={resolved.videoUrl}
                src={resolved.videoUrl}
                controls
                playsInline
                className="aspect-video w-full bg-black"
              />
            ) : (
              <div className="flex h-56 flex-col items-center justify-center gap-2 text-sm text-slate-500">
                <FileText className="h-6 w-6" />
                Video file: {videoFileName(recording.awb, recording.videoMime)}
                <span className="text-xs">
                  Not in local cache — open the vault folder to play it.
                </span>
              </div>
            )}
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <Badge tone="info">PHOTO COLLAGE 2×2</Badge>
            {recording.photoCollage ? (
              <span className="text-[11px] text-slate-500">
                {formatBytes(recording.photoBytes)}
              </span>
            ) : (
              <Badge tone="outline">not generated</Badge>
            )}
          </div>
          <div className="glass-soft overflow-hidden">
            {resolved?.photoUrl ? (
              <img
                src={resolved.photoUrl}
                alt={`${recording.awb} collage evidence`}
                className="aspect-square w-full object-contain bg-black"
              />
            ) : (
              <div className="flex h-56 flex-col items-center justify-center gap-2 text-sm text-slate-500">
                <FileText className="h-6 w-6" />
                {photoCollageFileName(recording.awb)}
                <span className="text-xs">
                  {recording.photoCollage
                    ? 'Not in local cache.'
                    : 'Photo collage is a ClaimRadar Pro feature.'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Order ID', recording.orderId],
          ['SKU', recording.sku],
          ['Courier', recording.courier],
          ['Qty', String(recording.qty)]
        ].map(([label, value]) => (
          <div key={label} className="glass-soft p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
            <div className="mt-1 truncate font-mono text-xs font-semibold text-slate-200">
              {value}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export default function VaultPage() {
  const toast = useToast();
  const { t } = useI18n();
  const { openPaywall } = usePaywall();
  const [tab, setTab] = useState<'recordings' | 'orders'>('recordings');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'dispatch' | 'return'>('all');
  const [selected, setSelected] = useState<RecordingMeta | null>(null);
  const [orderSortDesc, setOrderSortDesc] = useState(true);
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>('connected');
  const [lastSavedId] = useState<number | null>(() => {
    try {
      const stored = sessionStorage.getItem('cp_last_saved_id');
      return stored ? Number(stored) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    void getVaultStatus().then(setVaultStatus);
  }, []);

  const handleConnectVault = async () => {
    try {
      const mode = await connectVault();
      const status = await getVaultStatus();
      setVaultStatus(status);
      toast.success(
        mode === 'fs-api' ? 'Vault connected' : 'Downloads fallback active',
        'Evidence files will be organized automatically.'
      );
    } catch (e) {
      toast.error('Could not connect folder', e instanceof Error ? e.message : String(e));
    }
  };

  const PAGE_SIZE = 25;
  const [recPage, setRecPage] = useState(0);
  const [orderPage, setOrderPage] = useState(0);

  const totalRecordingsCount = useLiveQuery(() => db.recordings.count(), [], 0);
  const totalOrdersCount = useLiveQuery(() => db.orders.count(), [], 0);

  const recordings = useLiveQuery(
    () => {
      const q = search.trim().toUpperCase();
      if (!q && typeFilter === 'all') {
        return db.recordings
          .orderBy('startedAt')
          .reverse()
          .offset(recPage * PAGE_SIZE)
          .limit(PAGE_SIZE)
          .toArray();
      }
      return db.recordings
        .orderBy('startedAt')
        .reverse()
        .filter((r) => {
          if (typeFilter !== 'all' && r.type !== typeFilter) return false;
          if (!q) return true;
          return [r.awb, r.orderId, r.sku, r.courier].some((v) =>
            String(v ?? '')
              .toUpperCase()
              .includes(q)
          );
        })
        .offset(recPage * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .toArray();
    },
    [recPage, search, typeFilter],
    []
  );
  const orders = useLiveQuery(
    () => {
      const q = search.trim().toUpperCase();
      const base = db.orders.orderBy('createdAt');
      const ordered = orderSortDesc ? base.reverse() : base;
      if (!q) {
        return ordered
          .offset(orderPage * PAGE_SIZE)
          .limit(PAGE_SIZE)
          .toArray();
      }
      return ordered
        .filter((o) =>
          [o.awb, o.orderId, o.sku, o.courier, o.marketplace].some((v) =>
            String(v ?? '')
              .toUpperCase()
              .includes(q)
          )
        )
        .offset(orderPage * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .toArray();
    },
    [orderPage, search, orderSortDesc],
    []
  );

  const safeRecordings = useMemo(
    () => (Array.isArray(recordings) ? recordings : []),
    [recordings]
  );
  const safeOrders = useMemo(() => (Array.isArray(orders) ? orders : []), [orders]);

  const filteredRecordings = useMemo(() => {
    let list = safeRecordings;
    if (typeFilter !== 'all') list = list.filter((r) => r.type === typeFilter);
    if (search.trim()) {
      const q = search.trim().toUpperCase();
      list = list.filter((r) =>
        [r.awb, r.orderId, r.sku, r.courier].some((v) =>
          String(v ?? '')
            .toUpperCase()
            .includes(q)
        )
      );
    }
    return list;
  }, [safeRecordings, search, typeFilter]);

  const filteredOrders = useMemo(() => {
    let list = safeOrders;
    if (search.trim()) {
      const q = search.trim().toUpperCase();
      list = list.filter((o) =>
        [o.awb, o.orderId, o.sku, o.courier, o.marketplace].some((v) =>
          String(v ?? '')
            .toUpperCase()
            .includes(q)
        )
      );
    }
    return orderSortDesc ? list : [...list].reverse();
  }, [safeOrders, search, orderSortDesc]);

  const stats = useLiveQuery(
    async () => {
      let total = 0;
      let dispatch = 0;
      let returns = 0;
      let flagged = 0;
      let bytes = 0;
      await db.recordings.each((r) => {
        total += 1;
        if (r?.type === 'dispatch') dispatch += 1;
        else if (r?.type === 'return') returns += 1;
        if (r?.flagged) flagged += 1;
        bytes += (Number(r?.videoBytes) || 0) + (Number(r?.photoBytes) || 0);
      });
      return { total, dispatch, returns, flagged, bytes };
    },
    [],
    { total: 0, dispatch: 0, returns: 0, flagged: 0, bytes: 0 }
  );

  function exportOrdersCsv(rows: StoredOrder[]) {
    const safeRows = Array.isArray(rows) ? rows : [];
    const header =
      'AWB,Order ID,SKU,Size,Color,Qty,Courier,Marketplace,Invoice Total,Source File,Page\n';
    const body = safeRows
      .map((o) =>
        [
          o.awb,
          o.orderId,
          o.sku,
          o.size,
          o.color,
          o.qty,
          o.courier,
          o.marketplace,
          o.invoiceTotal ?? '',
          o.sourceFile,
          o.page
        ]
          .map(csvCell)
          .join(',')
      )
      .join('\n');
    downloadBlob(
      new Blob([header + body], { type: 'text/csv;charset=utf-8' }),
      `saboot_orders_${Date.now()}.csv`
    );
    toast.success('CSV exported', `${safeRows.length} rows`);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FolderArchive}
        kicker="MODULE B+C"
        title={t('vault.pageTitle')}
        subtitle={t('vault.pageSubtitle')}
        actions={
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'recordings', label: t('vault.tabRecordings', { count: stats?.total ?? 0 }) },
              { value: 'orders', label: t('vault.tabOrders', { count: safeOrders.length }) }
            ]}
          />
        }
      />

      {vaultStatus === 'unset' && (
        <Card className="border-warn-500/40 bg-warn-500/10 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warn-500/20 text-warn-300">
              <FolderArchive className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-base font-bold text-white">
                {t('vault.noFolderTitle')}
              </div>
              <div className="mt-1 text-xs leading-relaxed text-slate-300">
                {t('vault.noFolderBody')}
              </div>
            </div>
            <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
              <Button
                variant="primary"
                size="sm"
                icon={FolderArchive}
                className="w-full sm:w-auto"
                onClick={() => void handleConnectVault()}
              >
                {t('vault.connectFolderBtn')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {vaultStatus === 'permission' && (
        <Card className="border-warn-500/40 bg-warn-500/10 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warn-500/20 text-warn-300">
              <FolderArchive className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-base font-bold text-white">
                {t('storage.permissionNeededTitle')}
              </div>
              <div className="mt-1 text-xs leading-relaxed text-slate-300">
                {t('storage.permissionNeededBody')}
              </div>
            </div>
            <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
              <Button
                variant="primary"
                size="sm"
                icon={FolderArchive}
                className="w-full sm:w-auto"
                onClick={() => void handleConnectVault()}
              >
                {t('storage.reconnectButton')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <StorageProtectionCard compact />

      {/* Quick-Jump Section Bar */}
      <nav
        aria-label={t('vault.navLabel')}
        className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
      >
        {[
          {
            id: 'vault-library-section',
            label: tab === 'recordings' ? t('vault.jumpRecordings') : t('vault.jumpLabelMemory')
          },
          ...(isFeatureEnabled('operatorProfiles')
            ? [{ id: 'vault-operators-section', label: t('vault.jumpTeamKpis') }]
            : []),
          { id: 'vault-ops-section', label: t('vault.jumpWarehouseOps') }
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() =>
              document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="shrink-0 rounded-full border border-line bg-ink-900/70 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-proof-500/40 hover:bg-proof-500/10 hover:text-proof-300"
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div id="vault-library-section" className="scroll-mt-24 space-y-6">
      {tab === 'recordings' && (
        <>
          <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StaggerItem>
              <StatCard icon={Video} label={t('vault.kpiTotalRecordings')} value={stats?.total ?? 0} />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                icon={ArrowDownUp}
                label={t('vault.kpiDispatchReturn')}
                value={`${stats?.dispatch ?? 0} / ${stats?.returns ?? 0}`}
                tone="info"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                icon={Undo2}
                label={t('vault.kpiFlaggedReturns')}
                value={stats?.flagged ?? 0}
                tone="danger"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                icon={Database}
                label={t('vault.kpiEvidenceOnDisk')}
                value={formatBytes(stats?.bytes ?? 0)}
                tone="warn"
              />
            </StaggerItem>
          </Stagger>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="glass-soft flex w-full min-w-0 items-center gap-2 px-3 py-2 sm:w-auto sm:flex-1">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('vault.searchRecPlaceholder')}
                  className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="text-slate-500 hover:text-slate-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <Segmented
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { value: 'all', label: t('vault.filterPillAll') },
                  { value: 'dispatch', label: t('vault.filterPillDispatch') },
                  { value: 'return', label: t('vault.filterPillReturn') }
                ]}
              />
            </div>

            <div className="divide-y divide-line/60">
              {filteredRecordings.length === 0 ? (
                search.trim() ? (
                  <EmptyState
                    icon={Search}
                    title={t('vault.emptySearchTitle')}
                    description={t('vault.emptySearchDesc', { query: search })}
                    primaryAction={{
                      label: t('vault.clearSearch'),
                      onClick: () => setSearch(''),
                      icon: X,
                      variant: 'secondary'
                    }}
                  />
                ) : typeFilter !== 'all' ? (
                  <EmptyState
                    icon={Video}
                    title={t('vault.emptyTypeTitle', {
                      type:
                        typeFilter === 'dispatch'
                          ? t('vault.filterPillDispatch')
                          : t('vault.filterPillReturn')
                    })}
                    description={t('vault.emptyTypeDesc', {
                      type:
                        typeFilter === 'dispatch'
                          ? t('vault.filterPillDispatch')
                          : t('vault.filterPillReturn')
                    })}
                    primaryAction={{
                      label: t('vault.showAllRecordings'),
                      onClick: () => setTypeFilter('all'),
                      variant: 'secondary'
                    }}
                  />
                ) : (
                  <EmptyState
                    icon={Video}
                    title={t('vault.emptyVideosTitle')}
                    description={t('vault.emptyVideosDesc')}
                    primaryAction={{
                      label: t('vault.openRecorderBtn'),
                      onClick: () => {
                        window.location.hash = '#recorder';
                      },
                      icon: Video
                    }}
                    secondaryLink={
                      vaultStatus === 'unset'
                        ? {
                            label: t('vault.connectFolderFirst'),
                            onClick: () => void handleConnectVault(),
                            icon: FolderArchive
                          }
                        : undefined
                    }
                  />
                )
              ) : (
                filteredRecordings.map((r) => {
                  const isRecentlySaved = r.id === lastSavedId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelected(r)}
                      className={cn(
                        'flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-ink-850/70',
                        isRecentlySaved &&
                          'animate-[gold-pulse_2.2s_ease-out_1] border-l-2 border-proof-400 bg-proof-500/10 shadow-[0_0_16px_rgba(201,164,92,0.18)]'
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
                          r.type === 'dispatch'
                            ? 'border-info-500/25 bg-info-500/10 text-info-300'
                            : 'border-warn-500/25 bg-warn-500/10 text-warn-300'
                        )}
                      >
                        {r.type === 'dispatch' ? (
                          <Video className="h-4 w-4" />
                        ) : (
                          <Undo2 className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-white">
                            {r.awb}
                          </span>
                          <Badge tone={r.type === 'dispatch' ? 'info' : 'warn'}>
                            {recordingTypeLabel(r.type)}
                          </Badge>
                          {r.flagged && <Badge tone="danger">FLAGGED</Badge>}
                          {r.demo && <Badge tone="outline">demo</Badge>}
                          {r.photoCollage && <Badge tone="proof">collage</Badge>}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                          {r.sku} · {r.courier} · {vaultSubPath(r.type, r.startedAt, r.awb)}
                        </div>
                      </div>
                      <div className="hidden shrink-0 text-right sm:block">
                        <div className="font-mono text-xs text-slate-300 mono-tabular">
                          {r.durationSec}s · {formatBytes(r.videoBytes + r.photoBytes)}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {formatISTShort(r.startedAt)}
                        </div>
                      </div>
                      <Play className="h-4 w-4 shrink-0 text-slate-600" />
                    </button>
                  );
                })
              )}
            </div>
            {(totalRecordingsCount > PAGE_SIZE || recPage > 0) && (
              <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-slate-400">
                <span>
                  Page {recPage + 1} · Showing {filteredRecordings.length} of {totalRecordingsCount}{' '}
                  recordings
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={recPage === 0}
                    onClick={() => setRecPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={filteredRecordings.length < PAGE_SIZE}
                    onClick={() => setRecPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'orders' && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <div className="glass-soft flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('vault.searchOrdersPlaceholder')}
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={() => exportOrdersCsv(filteredOrders)}
              disabled={filteredOrders.length === 0}
            >
              {t('vault.exportCsvBtn')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={Trash2}
              onClick={() => {
                if (window.confirm(t('vault.clearMemoryConfirm'))) {
                  void db.orders.clear().then(() => toast.info(t('vault.clearMemoryDone')));
                }
              }}
            >
              {t('vault.clearMemoryBtn')}
            </Button>
          </div>
          <div className="max-h-[32rem] overflow-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-ink-900/95 backdrop-blur">
                <tr className="border-b border-line text-slate-500">
                  <th className="px-4 py-2.5">AWB</th>
                  <th className="px-4 py-2.5">Order</th>
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-4 py-2.5">Qty</th>
                  <th className="px-4 py-2.5">Courier</th>
                  <th className="px-4 py-2.5">Marketplace</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setOrderSortDesc((d) => !d)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-proof-300"
                    >
                      Cropped {orderSortDesc ? '↓' : '↑'}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="transition-colors hover:bg-ink-850/60">
                    <td className="px-4 py-2.5 font-mono text-[13px] font-semibold text-white">
                      {o.awb}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                      {truncate(o.orderId, 14)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-proof-300">{o.sku}</td>
                    <td className="px-4 py-2.5">
                      {o.qty > 1 ? (
                        <Badge tone="warn">×{o.qty}</Badge>
                      ) : (
                        <span className="font-mono text-xs text-slate-400">1</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="neutral">{o.courier}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400">{o.marketplace}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-300">
                      {formatRupees(o.invoiceTotal)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[11px] text-slate-500">
                      {formatISTShort(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredOrders.length === 0 &&
              (search.trim() ? (
                <EmptyState
                  icon={Search}
                  title={t('vault.emptyOrdersSearchTitle')}
                  description={t('vault.emptyOrdersSearchDesc', { query: search })}
                  primaryAction={{
                    label: t('vault.clearSearch'),
                    onClick: () => setSearch(''),
                    icon: X,
                    variant: 'secondary'
                  }}
                />
              ) : (
                <EmptyState
                  icon={BadgeIndianRupee}
                  title={t('vault.emptyOrdersTitle')}
                  description={t('vault.emptyOrdersDesc')}
                  primaryAction={{
                    label: t('vault.cropLabelsBtn'),
                    onClick: () => {
                      window.location.hash = '#labels';
                    },
                    icon: FileText
                  }}
                />
              ))}
          </div>
          {(totalOrdersCount > PAGE_SIZE || orderPage > 0) && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-slate-400">
              <span>
                Page {orderPage + 1} · Showing {filteredOrders.length} of {totalOrdersCount} orders
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={orderPage === 0}
                  onClick={() => setOrderPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  disabled={filteredOrders.length < PAGE_SIZE}
                  onClick={() => setOrderPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
      </div>

      {isFeatureEnabled('operatorProfiles') && (
        <SectionGroup
          id="vault-operators-section"
          icon={Users}
          title={t('vault.teamTitle')}
          subtitle={t('vault.teamSubtitle')}
          badge="WAREHOUSE"
          badgeTone="info"
        >
          <FeatureGate feature="operatorProfiles" requiredPlan="warehouse">
            <OperatorKpiPanel />
          </FeatureGate>
        </SectionGroup>
      )}

      <SectionGroup
        id="vault-ops-section"
        icon={Wrench}
        title={t('vault.opsTitle')}
        subtitle={t('vault.opsSubtitle')}
        badge="WAREHOUSE"
        badgeTone="info"
        actions={
          isFeatureEnabled('sessionAuditLog') ? (
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={() => {
                void assertPlanFeature('sessionAuditLog', {
                  onLocked: (err) => openPaywall({ plan: err.requiredPlan, reason: err.message })
                })
                  .then(() => {
                    const rows = safeRecordings;
                    const csv = buildSessionAuditCsv(rows);
                    downloadBlob(
                      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                      buildSessionAuditFileName()
                    );
                    toast.success('Audit CSV exported', `${rows.length} recording row(s)`);
                  })
                  .catch((err) => {
                    if (!(err instanceof FeatureLockedError)) {
                      toast.error(
                        'Export failed',
                        err instanceof Error ? err.message : String(err)
                      );
                    }
                  });
              }}
              data-testid="export-session-csv-btn"
            >
              {t('vault.exportAuditCsvBtn')}
            </Button>
          ) : undefined
        }
      >
        <FeatureGate feature="returnRestockQueue" requiredPlan="warehouse">
          <VaultOpsPanel />
        </FeatureGate>
      </SectionGroup>

      <RecordingPlayer recording={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
