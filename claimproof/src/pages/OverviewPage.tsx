import { useEffect, useState } from 'react';
import { m } from 'framer-motion';
import { BRAND } from '../config/brand';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FolderOpen,
  IndianRupee,
  Package,
  Radar,
  ScanBarcode,
  Timer,
  TrendingUp,
  Video
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSetting } from '../db/schema';
import {
  dismissTour,
  getOnboardingState,
  openOnboardingModal,
  startWalkthroughTour
} from '../services/onboardingService';
import { WalkthroughBanner } from '../components/onboarding/WalkthroughGuide';
import {
  consumablesAlertDue,
  FREE_AWBS_PER_DAY,
  FREE_LABELS_PER_DAY,
  getCumulativeLabels,
  getTodayUsage,
  markConsumablesShown
} from '../lib/quota';
import { claimWindowLabel, recordingTypeLabel } from '../lib/claimRules';
import { MARKETPLACE_CLAIM_WINDOWS } from '../config/claimWindows';
import { ddMmm, formatCountdown, formatISTShort, greeting, istDateKey } from '../lib/dateUtils';
import { istDayStartEpoch, type Route } from '../lib/router';
import { cn } from '../lib/utils';
import { prefetchRoute } from '../lib/routePrefetch';
import { getVaultStatus } from '../services/vaultWriter';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingSkeleton,
  LogoMark,
  PageHeader,
  Ring,
  StatCard,
  Stagger,
  StaggerItem
} from '../components/ui';
import { SectionGroup } from '../components/ui/SectionGroup';
import { useLicense } from '../services/licenseService';
import { usePaywall } from '../providers/PaywallProvider';

function PipelineCard({
  icon: Icon,
  step,
  title,
  body,
  stat,
  cta,
  onClick,
  accent
}: {
  icon: typeof ScanBarcode;
  step: string;
  title: string;
  body: string;
  stat: string;
  cta: string;
  onClick: () => void;
  accent: 'proof' | 'danger' | 'info';
}) {
  const chip =
    accent === 'proof'
      ? 'border-proof-500/25 bg-proof-500/12 text-proof-300'
      : accent === 'danger'
        ? 'border-danger-500/25 bg-danger-500/12 text-danger-300'
        : 'border-info-500/25 bg-info-500/12 text-info-300';
  const topBar =
    accent === 'proof'
      ? 'via-proof-400/50'
      : accent === 'danger'
        ? 'via-danger-400/50'
        : 'via-info-400/50';
  return (
    <Card hover className="group relative flex h-full flex-col overflow-hidden p-5">
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-100',
          topBar
        )}
      />
      <div className="flex items-start justify-between">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-inner transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 ${chip}`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <span className="rounded-md border border-line bg-ink-800/70 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          {step}
        </span>
      </div>
      <div className="mt-4 font-display text-lg font-bold text-white">{title}</div>
      <div className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-400">{body}</div>
      <div className="mt-4 font-mono text-sm font-semibold text-proof-300 mono-tabular">{stat}</div>
      <Button
        variant="secondary"
        size="sm"
        iconRight={ArrowRight}
        onClick={onClick}
        onMouseEnter={() => prefetchRoute(step === 'STEP 1' ? 'labels' : step === 'STEP 2' ? 'recorder' : 'claims')}
        onFocus={() => prefetchRoute(step === 'STEP 1' ? 'labels' : step === 'STEP 2' ? 'recorder' : 'claims')}
        className="mt-3 w-full"
      >
        {cta}
      </Button>
    </Card>
  );
}

function WeekChart({ data }: { data: { key: string; labels: number; recordings: number }[] }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.labels, d.recordings)));
  return (
    <div className="flex items-end justify-between gap-2 pt-4 sm:gap-3">
      {data.map((d, i) => (
        <div key={d.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <div className="flex h-24 w-full items-end justify-center gap-1">
            <m.div
              className="w-2 rounded-t-[4px] bg-proof-500 sm:w-3"
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(4, (d.labels / max) * 100)}%` }}
              transition={{ delay: i * 0.05, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              title={`${d.labels} labels cropped`}
            />
            <m.div
              className="w-2 rounded-t-[4px] bg-info-500 sm:w-3"
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(4, (d.recordings / max) * 100)}%` }}
              transition={{ delay: i * 0.05 + 0.06, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              title={`${d.recordings} proof clips`}
            />
          </div>
          <div className="font-mono text-[9px] text-slate-500">
            {ddMmm(new Date(`${d.key}T12:00:00+05:30`).getTime())}
          </div>
        </div>
      ))}
    </div>
  );
}

function SetupChecklist({
  navigate,
  batches,
  recordings,
  claimsTotal,
  vaultStatus,
  plan
}: {
  navigate: (r: Route) => void;
  batches: number | undefined;
  recordings: number | undefined;
  claimsTotal: number | undefined;
  vaultStatus: string | undefined;
  plan: string;
}) {
  const steps = [
    {
      label: 'Crop a label batch',
      done: (batches ?? 0) > 0,
      route: 'labels' as Route,
      icon: ScanBarcode
    },
    {
      label: 'Record a parcel proof video',
      done: (recordings ?? 0) > 0,
      route: 'recorder' as Route,
      icon: Video
    },
    {
      label: 'Connect the evidence vault',
      done: vaultStatus === 'connected',
      route: 'settings' as Route,
      icon: FolderOpen
    },
    {
      label: 'Prepare a claim pack',
      done: (claimsTotal ?? 0) > 0,
      route: 'claims' as Route,
      icon: Radar
    },
    {
      label: 'Go premium with a plan',
      done: plan !== 'free',
      route: 'pricing' as Route,
      icon: IndianRupee
    }
  ];
  const done = steps.filter((s) => s.done).length;
  const all = done === steps.length;
  return (
    <div>
      <div className="flex items-center gap-4">
        <Ring progress={done / steps.length} size={56} stroke={6} tone={all ? 'proof' : 'info'}>
          <span className="font-mono text-xs font-bold text-slate-200 mono-tabular">
            {done}/{steps.length}
          </span>
        </Ring>
        <div className="min-w-0">
          <div className="font-display text-base font-bold text-white">
            {all ? 'Station fully armed' : 'Set up your station'}
          </div>
          <div className="text-xs text-slate-500">
            {all
              ? 'Every module is live — happy packing.'
              : 'Five quick steps to a fully armed packing station.'}
          </div>
        </div>
      </div>
      <div className="mt-4 space-y-0.5">
        {steps.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => navigate(s.route)}
            className="group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-ink-800/50"
          >
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                s.done ? 'border-transparent bg-proof-500' : 'border-line-bright'
              )}
            >
              {s.done ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-on-accent" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
              )}
            </span>
            <span
              className={cn(
                'flex-1 text-sm',
                s.done ? 'text-slate-500 line-through decoration-slate-600' : 'text-slate-200'
              )}
            >
              {s.label}
            </span>
            <s.icon className="h-3.5 w-3.5 shrink-0 text-slate-600 transition-colors group-hover:text-slate-400" />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function OverviewPage({ navigate }: { navigate: (r: Route) => void }) {
  const license = useLicense();
  const { openPaywall } = usePaywall();
  const [showWalkthroughBanner, setShowWalkthroughBanner] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getOnboardingState().then((s) => {
      if (cancelled) return;
      const seen = s.completed || s.skipped || s.tourCompleted || s.tourDismissed;
      setShowWalkthroughBanner(!seen);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Single IndexedDB range query for the 7-day chart instead of 7 sequential queries
  const week = useLiveQuery(async () => {
    const todayStart = istDayStartEpoch();
    const weekStart = todayStart - 6 * 86_400_000;
    const weekEnd = todayStart + 86_400_000;
    const keys: string[] = [];
    for (let i = 6; i >= 0; i--) {
      keys.push(istDateKey(new Date(todayStart - i * 86_400_000 + 12 * 3_600_000)));
    }
    const [usageRows, weekRecordings] = await Promise.all([
      db.usage_counters.bulkGet(keys),
      db.recordings.where('startedAt').between(weekStart, weekEnd).toArray()
    ]);
    const recCounts = new Map<string, number>();
    for (const r of weekRecordings) {
      const k = istDateKey(new Date(r.startedAt));
      recCounts.set(k, (recCounts.get(k) ?? 0) + 1);
    }
    return keys.map((key, idx) => ({
      key,
      labels: usageRows[idx]?.labelsCropped ?? 0,
      recordings: recCounts.get(key) ?? 0
    }));
  }, []);

  const batchesCount = useLiveQuery(() => db.batches.count(), []);
  const vaultStatus = useLiveQuery(() => getVaultStatus(), []);

  const usage = useLiveQuery(() => getTodayUsage(), []);
  const consumables = useLiveQuery(
    async () => ({
      cumulative: await getCumulativeLabels(),
      lastShown: await getSetting<number>('consumables_last_shown', 0)
    }),
    []
  );
  const ordersInMemory = useLiveQuery(() => db.orders.count(), []);
  const totalRecordings = useLiveQuery(() => db.recordings.count(), []);
  const todayStartKey = istDateKey();
  const recordingsToday = useLiveQuery(
    () => db.recordings.where('startedAt').aboveOrEqual(istDayStartEpoch()).count(),
    [todayStartKey]
  );

  // Indexed counts + bounded pending list (zero full-table .toArray() scan)
  const claimsSummary = useLiveQuery(async () => {
    const [total, pending, won, lost] = await Promise.all([
      db.claims.count(),
      db.claims.where('status').anyOf('pending', 'prepared').sortBy('deadlineAt'),
      db.claims.where('status').equals('won').count(),
      db.claims.where('status').equals('lost').count()
    ]);
    const resolved = won + lost;
    return {
      total,
      pending,
      stats: {
        won,
        lost,
        rate: resolved >= 10 ? Math.round((won / resolved) * 100) : null
      }
    };
  }, []);
  const claimsTotal = claimsSummary?.total;
  const pendingClaims = claimsSummary?.pending;
  const claimStats = claimsSummary?.stats;

  const nearestClaim = pendingClaims && pendingClaims.length > 0 ? pendingClaims[0] : undefined;
  const showConsumables =
    consumables && consumablesAlertDue(consumables.cumulative, consumables.lastShown);

  const activity = useLiveQuery(async () => {
    const recs = await db.recordings.orderBy('startedAt').reverse().limit(8).toArray();
    const claims = await db.claims.orderBy('returnScanAt').reverse().limit(8).toArray();
    const merged = [
      ...recs.map((r) => ({
        kind: 'recording' as const,
        at: r.startedAt,
        awb: r.awb,
        title: `${recordingTypeLabel(r.type)} recorded`,
        detail: `${r.durationSec}s · ${r.courier}${r.demo ? ' · demo cam' : ''}`,
        flagged: r.flagged
      })),
      ...claims.map((c) => ({
        kind: 'claim' as const,
        at: c.returnScanAt,
        awb: c.awb,
        title: `Bad return flagged — ${c.flagReason}`,
        detail: `${claimWindowLabel(c.marketplace)} · ${c.sku}`,
        flagged: false
      }))
    ];
    return merged.sort((a, b) => b.at - a.at).slice(0, 8);
  }, []);

  return (
    <div className="space-y-6">
      {/* ── Calm, optional first-time walkthrough banner (never blocks load) ── */}
      <WalkthroughBanner
        visible={showWalkthroughBanner}
        onStartTour={() => {
          setShowWalkthroughBanner(false);
          startWalkthroughTour();
        }}
        onOpenSetup={() => {
          setShowWalkthroughBanner(false);
          openOnboardingModal();
        }}
        onDismiss={() => {
          setShowWalkthroughBanner(false);
          void dismissTour();
        }}
      />

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <Card className="card-specular relative overflow-hidden border-line-bright/70">
        <div className="grid-bg absolute inset-0 opacity-60" />
        {/* Brand seal watermark — replaces the generic drifting gradient blob */}
        <LogoMark
          size={360}
          className="pointer-events-none absolute -right-16 -top-20 opacity-[0.075] sm:-right-10"
        />
        <div className="relative p-5 sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="proof">LOCAL-FIRST · ₹0 SERVER</Badge>
            <Badge tone="outline">Meesho, Flipkart, Amazon &amp; AJIO</Badge>
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-[2.7rem] sm:leading-[1.08]">
            {greeting()}, seller.{' '}
            <span className="text-gradient-gold">Every parcel, proven.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-400">
            Crop labels to thermal size, record uncut barcode-verified packing videos, and track
            every marketplace claim window. All on this PC, free to start.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button
              variant="primary"
              size="lg"
              icon={ScanBarcode}
              className="w-full sm:w-auto"
              onClick={() => navigate('labels')}
              onMouseEnter={() => prefetchRoute('labels')}
              onFocus={() => prefetchRoute('labels')}
            >
              Crop labels
            </Button>
            <Button
              variant="outline"
              size="lg"
              icon={Video}
              className="w-full sm:w-auto"
              onClick={() => navigate('recorder')}
              onMouseEnter={() => prefetchRoute('recorder')}
              onFocus={() => prefetchRoute('recorder')}
            >
              Open AWB Recorder
            </Button>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line/70 pt-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-proof-400" />
              On-device local vault
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-proof-400" />
              Burnt-in IST timestamps
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-proof-400" />
              Works completely offline
            </span>
          </div>
        </div>
      </Card>

      {/* ── Stats ────────────────────────────────────────────────── */}
      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem>
          <StatCard
            icon={ScanBarcode}
            label="Labels cropped today"
            value={usage?.labelsCropped ?? 0}
            sub={
              license.plan === 'free' && FREE_LABELS_PER_DAY !== null
                ? `Free limit ${FREE_LABELS_PER_DAY}/day`
                : 'Unlimited free'
            }
            tone="proof"
            progress={
              license.plan === 'free' && FREE_LABELS_PER_DAY !== null
                ? { value: usage?.labelsCropped ?? 0, max: FREE_LABELS_PER_DAY }
                : undefined
            }
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            icon={Video}
            label="Parcels recorded today"
            value={recordingsToday ?? 0}
            sub={license.plan === 'free' ? `Free limit ${FREE_AWBS_PER_DAY}/day` : 'Unlimited plan'}
            tone="info"
            progress={
              license.plan === 'free'
                ? { value: recordingsToday ?? 0, max: FREE_AWBS_PER_DAY }
                : undefined
            }
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            icon={Radar}
            label="Pending claims"
            value={pendingClaims?.length ?? 0}
            sub={
              nearestClaim
                ? `${formatCountdown(nearestClaim.deadlineAt - Date.now())} to next deadline`
                : 'Nothing waiting'
            }
            tone={(pendingClaims?.length ?? 0) > 0 ? 'danger' : 'proof'}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            icon={TrendingUp}
            label="Dispute resolution rate"
            value={
              claimStats?.rate === null || claimStats?.rate === undefined ? '—' : claimStats.rate
            }
            suffix={claimStats?.rate !== null && claimStats?.rate !== undefined ? '%' : undefined}
            sub={
              claimStats?.rate === null
                ? `${claimStats?.won ?? 0} won · ${claimStats?.lost ?? 0} lost (${(claimStats?.won ?? 0) + (claimStats?.lost ?? 0)}/10 to unlock %)`
                : `${claimStats?.won ?? 0} won · ${claimStats?.lost ?? 0} lost (your own results)`
            }
            tone="warn"
          />
        </StaggerItem>
      </Stagger>

      {/* ── Pipeline ─────────────────────────────────────────────── */}
      <div>
        <PageHeader
          icon={ChevronRight}
          kicker="THE DAILY LOOP"
          title="From label PDF to won claim"
          className="mb-4 [&>div>h1]:text-lg"
        />
        <Stagger className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3">
          <StaggerItem className="h-full">
            <PipelineCard
              icon={ScanBarcode}
              step="STEP 1"
              title="SmartLabel SKU+"
              body="Drop up to 15 label PDFs. Vector-crop to 4×6, stamp SKU · Size · Qty, auto-sort by courier and print the picklist manifest."
              stat={`${ordersInMemory ?? 0} AWBs loaded in memory`}
              cta="Open SmartLabel Studio"
              onClick={() => navigate('labels')}
              accent="proof"
            />
          </StaggerItem>
          <StaggerItem className="h-full">
            <PipelineCard
              icon={Video}
              step="STEP 2"
              title={`${BRAND.name} AWB`}
              body="Scan a barcode — the uncut video starts itself with a burnt-in timestamp bar. Scan the next parcel and it chains in under 100 ms."
              stat={`${totalRecordings ?? 0} proof clips in the vault`}
              cta="Open the Recorder"
              onClick={() => navigate('recorder')}
              accent="info"
            />
          </StaggerItem>
          <StaggerItem className="h-full">
            <PipelineCard
              icon={Radar}
              step="STEP 3"
              title="ClaimRadar Pro"
              body={`Flag bad returns with F2. Deadlines tick per marketplace — Amazon SAFE-T ${Math.round(MARKETPLACE_CLAIM_WINDOWS.Amazon.hours / 24)} days (verified), others configurable per your seller panel — with 1-click evidence.`}
              stat={
                nearestClaim
                  ? `${formatCountdown(nearestClaim.deadlineAt - Date.now())} — ${nearestClaim.awb}`
                  : 'No live deadlines'
              }
              cta="Open ClaimRadar"
              onClick={() => navigate('claims')}
              accent="danger"
            />
          </StaggerItem>
        </Stagger>
      </div>

      {/* ── Weekly Trends & Station Setup (collapsible to reduce clutter) ── */}
      <SectionGroup
        id="overview-trends-section"
        icon={TrendingUp}
        title="Weekly Activity & Station Setup"
        subtitle="7-day labels vs proof clips chart and quick station checklist."
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <Card className="p-5 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-display text-base font-bold text-white">Last 7 days</div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-proof-500" /> Labels
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-info-500" /> Clips
                </span>
              </div>
            </div>
            <WeekChart data={week ?? []} />
          </Card>
          <Card className="p-5 lg:col-span-2">
            <SetupChecklist
              navigate={navigate}
              batches={batchesCount}
              recordings={totalRecordings}
              claimsTotal={claimsTotal}
              vaultStatus={vaultStatus}
              plan={license.plan}
            />
          </Card>
        </div>
      </SectionGroup>

      {showConsumables && (
        <Card className="flex flex-col gap-4 border-warn-500/30 p-5 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-warn-500/25 bg-warn-500/12 text-warn-300">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">
              Packing Supply Alert: ~{(consumables?.cumulative ?? 0).toLocaleString('en-IN')}{' '}
              labels printed.
            </div>
            <div className="mt-0.5 text-xs text-slate-400">
              Reorder 4×6 thermal rolls &amp; security courier bags at direct Surat factory rates
              before you run out mid-dispatch.
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void markConsumablesShown(consumables?.cumulative ?? 0);
            }}
          >
            Got it
          </Button>
        </Card>
      )}

      {/* ── Free-tier upsell ─────────────────────────────────────── */}
      {license.plan === 'free' && (
        <Card glow className="relative overflow-hidden p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="font-display text-lg font-bold text-white">
                You&apos;re on Free — Unlimited labels &amp; {FREE_AWBS_PER_DAY} videos/day
              </div>
              <div className="mt-1 text-sm text-slate-400">
                Starter Station (from ₹208/mo) removes all limits on this PC. ClaimRadar Pro (from
                ₹375/mo) adds the photo collage engine, return matcher, and marketplace deadline
                radar.
              </div>
            </div>
            <Button
              variant="primary"
              size="lg"
              onClick={() =>
                openPaywall({ scope: 'general', reason: 'Unlock unlimited recording & ClaimRadar' })
              }
            >
              See plans
            </Button>
          </div>
        </Card>
      )}

      {/* ── Activity + deadlines ─────────────────────────────────── */}
      <SectionGroup
        id="overview-activity-section"
        icon={Timer}
        title="Recent Activity & Live Deadlines"
        subtitle="Latest packing/return clips and upcoming marketplace dispute windows."
      >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div className="font-display text-base font-bold text-white">Recent activity</div>
            <Button
              variant="ghost"
              size="xs"
              iconRight={ArrowRight}
              onClick={() => navigate('vault')}
            >
              Vault
            </Button>
          </div>
          <div className="mt-3 divide-y divide-line">
            {activity === undefined ? (
              <LoadingSkeleton variant="table" lines={3} ariaLabel="Loading recent activity..." />
            ) : activity.length === 0 ? (
              <EmptyState
                icon={Video}
                title="No recordings yet"
                description="Crop a label batch, then scan its first barcode in the AWB Recorder to record proof."
                primaryAction={{
                  label: 'Crop labels',
                  onClick: () => navigate('labels'),
                  icon: ScanBarcode
                }}
                className="py-8"
              />
            ) : (
              activity.map((item, i) => (
                <div key={`${item.awb}-${item.at}-${i}`} className="flex items-center gap-3 py-2.5">
                  {item.kind === 'recording' ? (
                    <Video className="h-4 w-4 shrink-0 text-info-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-warn-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm text-slate-200">{item.title}</span>
                      {item.flagged && <Badge tone="danger">FLAGGED</Badge>}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                      {item.awb} · {item.detail}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-[11px] text-slate-500 mono-tabular">
                    {formatISTShort(item.at)}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div className="font-display text-base font-bold text-white">Deadline radar</div>
            <Button
              variant="ghost"
              size="xs"
              iconRight={ArrowRight}
              onClick={() => navigate('claims')}
            >
              ClaimRadar
            </Button>
          </div>
          <div className="mt-3 space-y-3">
            {pendingClaims === undefined ? (
              <LoadingSkeleton variant="table" lines={2} ariaLabel="Loading pending claims..." />
            ) : pendingClaims.length === 0 ? (
              <EmptyState
                icon={Timer}
                title="No live deadlines"
                description="When you unbox a damaged, missing, or swapped return, press F2 in the Recorder to flag it here."
                secondaryLink={{
                  label: 'Open Recorder',
                  onClick: () => navigate('recorder')
                }}
                className="py-8"
              />
            ) : (
              pendingClaims.slice(0, 4).map((claim) => {
                const left = claim.deadlineAt - Date.now();
                const tone =
                  left <= 0
                    ? 'danger'
                    : left < 8 * 3_600_000
                      ? 'danger'
                      : left < 24 * 3_600_000
                        ? 'warn'
                        : 'proof';
                return (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => navigate('claims')}
                    className="glass-soft flex w-full items-center gap-3 p-3 text-left transition-colors hover:border-line-bright"
                  >
                    <Timer
                      className={`h-4 w-4 shrink-0 ${tone === 'danger' ? 'text-danger-400' : tone === 'warn' ? 'text-warn-400' : 'text-proof-400'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-sm font-semibold text-white">
                        {claim.awb}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {claimWindowLabel(claim.marketplace)}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 font-mono text-xs font-bold mono-tabular ${
                        tone === 'danger'
                          ? 'text-danger-300'
                          : tone === 'warn'
                            ? 'text-warn-300'
                            : 'text-proof-300'
                      }`}
                    >
                      {formatCountdown(left)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>
      </div>
      </SectionGroup>
    </div>
  );
}
