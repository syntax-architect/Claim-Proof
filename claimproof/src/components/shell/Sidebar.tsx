import { useState } from 'react';
import {
  ChevronDown,
  Compass,
  FolderArchive,
  IndianRupee,
  LayoutDashboard,
  Radar,
  ScanBarcode,
  Settings,
  ShieldCheck,
  Video,
  Wallet
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { m } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { db } from '../../db/schema';
import { cn } from '../../lib/utils';
import { ROUTE_LABELS, type Route } from '../../lib/router';
import { prefetchRoute } from '../../lib/routePrefetch';
import { useWorkspaceMode } from '../../lib/workspaceMode';
import { startWalkthroughTour } from '../../services/onboardingService';
import { BRAND } from '../../config/brand';
import { Badge, Logo } from '../ui';
import { useI18n, type I18nKey } from '../../lib/i18n';

interface NavEntry {
  route: Route;
  label: string;
  icon: LucideIcon;
  badge?: number;
  badgeTone?: 'proof' | 'danger' | 'warn' | 'neutral';
}

const SHORTCUT_HINTS: Partial<Record<Route, string>> = {
  overview: 'G then O',
  labels: 'G then L',
  recorder: 'G then R',
  claims: 'G then C',
  money: 'Money & P&L',
  vault: 'G then V',
  verify: 'Offline SHA-256 verifier',
  settings: 'G then S'
};

function NavItem({
  entry,
  active,
  onClick
}: {
  entry: NavEntry;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = entry.icon;
  const hint = SHORTCUT_HINTS[entry.route];
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => prefetchRoute(entry.route)}
      onFocus={() => prefetchRoute(entry.route)}
      aria-current={active ? 'page' : undefined}
      title={hint ? `${entry.label} (${hint})` : entry.label}
      className={cn(
        'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150',
        active ? 'text-proof-300' : 'text-slate-400 hover:bg-ink-800/60 hover:text-slate-200'
      )}
    >
      {active && (
        <m.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute inset-0 rounded-xl border border-proof-400/40 bg-proof-500/10 shadow-[0_0_14px_rgba(201,164,92,0.15)]"
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
      {active && (
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-proof-400 shadow-[0_0_8px_rgba(201,164,92,0.45)]" />
      )}
      <Icon className="relative z-10 h-4.5 w-4.5 shrink-0 transition-colors duration-150 group-hover:text-proof-300" />
      <span className="relative z-10 flex-1 truncate text-left">{entry.label}</span>
      {entry.badge !== undefined && entry.badge > 0 && (
        <span className="relative z-10">
          <Badge tone={entry.badgeTone ?? 'neutral'}>{entry.badge}</Badge>
        </span>
      )}
    </button>
  );
}

export default function Sidebar({
  route,
  navigate
}: {
  route: Route;
  navigate: (r: Route) => void;
}) {
  const { t } = useI18n();
  const [workspaceMode, setWorkspaceMode] = useWorkspaceMode();
  const [advancedOpen, setAdvancedOpen] = useState(
    () => route === 'money' || route === 'verify'
  );
  const pendingClaims = useLiveQuery(
    () => db.claims.where('status').anyOf('pending', 'prepared').count(),
    []
  );
  const ordersInMemory = useLiveQuery(() => db.orders.count(), []);

  const getLabel = (r: Route) => {
    const key = `nav.${r}` as I18nKey;
    try {
      const loc = t(key);
      if (loc && loc !== key) return loc;
    } catch {
      // fallback
    }
    return ROUTE_LABELS[r];
  };

  const operate: NavEntry[] = [
    { route: 'overview', label: getLabel('overview'), icon: LayoutDashboard },
    {
      route: 'labels',
      label: getLabel('labels'),
      icon: ScanBarcode,
      badge: ordersInMemory ?? 0,
      badgeTone: 'neutral'
    },
    { route: 'recorder', label: getLabel('recorder'), icon: Video },
    {
      route: 'claims',
      label: getLabel('claims'),
      icon: Radar,
      badge: pendingClaims ?? 0,
      badgeTone: 'danger'
    },
    ...(workspaceMode === 'full'
      ? [{ route: 'money' as Route, label: getLabel('money'), icon: Wallet }]
      : [])
  ];

  const manage: NavEntry[] = [
    { route: 'vault', label: getLabel('vault'), icon: FolderArchive },
    ...(workspaceMode === 'full'
      ? [{ route: 'verify' as Route, label: getLabel('verify'), icon: ShieldCheck }]
      : []),
    { route: 'pricing', label: getLabel('pricing'), icon: IndianRupee },
    { route: 'settings', label: getLabel('settings'), icon: Settings }
  ];

  const advancedEntries: NavEntry[] = [
    { route: 'money', label: getLabel('money'), icon: Wallet },
    { route: 'verify', label: getLabel('verify'), icon: ShieldCheck }
  ];

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-ink-900/60 px-3 py-5 backdrop-blur-xl md:flex">
      <div className="mb-5 border-b border-line/70 px-3 pb-5">
        <Logo />
      </div>

      <div className="space-y-6 overflow-y-auto">
        <div>
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {t('sidebar.groupDaily')}
          </div>
          <nav className="space-y-1">
            {operate.map((entry) => (
              <NavItem
                key={entry.route}
                entry={entry}
                active={route === entry.route}
                onClick={() => navigate(entry.route)}
              />
            ))}
          </nav>
        </div>
        <div>
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {t('sidebar.groupTools')}
          </div>
          <nav className="space-y-1">
            {manage.map((entry) => (
              <NavItem
                key={entry.route}
                entry={entry}
                active={route === entry.route}
                onClick={() => navigate(entry.route)}
              />
            ))}
          </nav>
        </div>

        {workspaceMode === 'essentials' && (
          <div>
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              data-testid="sidebar-advanced-toggle"
              className="flex w-full items-center justify-between px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 transition-colors hover:text-slate-300"
            >
              <span>{t('workspace.advancedTools')}</span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform duration-150',
                  advancedOpen ? 'rotate-0' : '-rotate-90'
                )}
              />
            </button>
            {advancedOpen && (
              <nav className="space-y-1">
                {advancedEntries.map((entry) => (
                  <NavItem
                    key={entry.route}
                    entry={entry}
                    active={route === entry.route}
                    onClick={() => navigate(entry.route)}
                  />
                ))}
              </nav>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto space-y-2.5 pt-6">
        <div
          className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-950/60 p-1"
          data-testid="sidebar-workspace-mode"
        >
          <button
            type="button"
            onClick={() => setWorkspaceMode('essentials')}
            aria-pressed={workspaceMode === 'essentials'}
            className={cn(
              'rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
              workspaceMode === 'essentials'
                ? 'bg-proof-500/20 text-proof-300'
                : 'text-slate-500 hover:text-slate-300'
            )}
          >
            {t('workspace.dailyMode')}
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('full')}
            aria-pressed={workspaceMode === 'full'}
            className={cn(
              'rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
              workspaceMode === 'full'
                ? 'bg-proof-500/20 text-proof-300'
                : 'text-slate-500 hover:text-slate-300'
            )}
          >
            {t('workspace.allTools')}
          </button>
        </div>
        <button
          type="button"
          onClick={() => startWalkthroughTour()}
          data-testid="sidebar-walkthrough-button"
          className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-ink-800/40 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-proof-400/40 hover:bg-proof-500/10 hover:text-proof-300"
        >
          <Compass className="h-4 w-4 shrink-0 text-proof-400" />
          <span className="truncate">{t('sidebar.guideAndTour')}</span>
        </button>
        <div className="glass-soft flex items-center gap-2.5 p-3">
          <ShieldCheck className="h-4 w-4 shrink-0 text-proof-400" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-200">Local-first storage</div>
            <div className="text-[10px] text-slate-500">₹0 server · files stay on this PC</div>
          </div>
        </div>
        <div className="px-3 font-mono text-[10px] text-slate-600">{BRAND.legalName} v1.0.0</div>
      </div>
    </aside>
  );
}

/** Compact icon rail for small screens. */
export function MobileNav({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const { t } = useI18n();
  const getLabel = (r: Route) => {
    const key = `nav.${r}` as I18nKey;
    try {
      const loc = t(key);
      if (loc && loc !== key) return loc;
    } catch {
      // fallback
    }
    return ROUTE_LABELS[r];
  };

  const entries: NavEntry[] = [
    { route: 'overview', label: getLabel('overview'), icon: LayoutDashboard },
    { route: 'labels', label: getLabel('labels'), icon: ScanBarcode },
    { route: 'recorder', label: getLabel('recorder'), icon: Video },
    { route: 'claims', label: getLabel('claims'), icon: Radar },
    { route: 'money', label: getLabel('money'), icon: Wallet },
    { route: 'vault', label: getLabel('vault'), icon: FolderArchive },
    { route: 'verify', label: getLabel('verify'), icon: ShieldCheck },
    { route: 'pricing', label: getLabel('pricing'), icon: IndianRupee },
    { route: 'settings', label: getLabel('settings'), icon: Settings }
  ];
  return (
    <div className="relative border-b border-line bg-ink-900 md:hidden">
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 py-2 pr-8">
        {entries.map(({ route: r, label, icon: Icon }) => (
          <button
            key={r}
            type="button"
            onClick={() => navigate(r)}
            onMouseEnter={() => prefetchRoute(r)}
            onFocus={() => prefetchRoute(r)}
            aria-current={route === r ? 'page' : undefined}
            className={cn(
              'relative flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              route === r ? 'text-proof-300' : 'text-slate-400 active:bg-ink-800/70'
            )}
          >
            {route === r && (
              <m.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 rounded-lg border border-proof-400/40 bg-proof-500/10 shadow-[0_0_10px_rgba(201,164,92,0.15)]"
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              />
            )}
            <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
            <span className="relative z-10">{label}</span>
          </button>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-ink-900 to-transparent"
      />
    </div>
  );
}
