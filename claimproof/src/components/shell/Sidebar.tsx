import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  FolderArchive,
  IndianRupee,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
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
import { Badge, Logo, LogoMark } from '../ui';
import { useI18n, type I18nKey } from '../../lib/i18n';

interface NavEntry {
  route: Route;
  label: string;
  icon: LucideIcon;
  iconColor?: string;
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
  collapsed,
  onClick
}: {
  entry: NavEntry;
  active: boolean;
  collapsed?: boolean;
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
      aria-label={collapsed ? entry.label : undefined}
      title={hint ? `${entry.label} (${hint})` : entry.label}
      className={cn(
        'group relative flex w-full items-center rounded-xl py-2 text-sm font-medium transition-colors duration-150',
        collapsed ? 'justify-center px-0' : 'gap-3 px-3',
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
      <Icon
        className={cn(
          'relative z-10 h-4.5 w-4.5 shrink-0 transition-colors duration-150',
          active
            ? (entry.iconColor ?? 'text-proof-300')
            : cn(entry.iconColor ?? 'text-slate-400', 'opacity-75 group-hover:opacity-100')
        )}
      />
      {!collapsed && <span className="relative z-10 flex-1 truncate text-left">{entry.label}</span>}
      {!collapsed && entry.badge !== undefined && entry.badge > 0 && (
        <span className="relative z-10">
          <Badge tone={entry.badgeTone ?? 'neutral'}>{entry.badge}</Badge>
        </span>
      )}
      {collapsed && entry.badge !== undefined && entry.badge > 0 && (
        <span
          className={cn(
            'absolute right-1.5 top-1.5 z-20 h-2 w-2 rounded-full',
            entry.badgeTone === 'danger' ? 'bg-danger-400' : 'bg-proof-400'
          )}
          aria-hidden="true"
        />
      )}
    </button>
  );
}

const SIDEBAR_COLLAPSED_KEY = 'saboot_sidebar_collapsed';

export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };
  return [collapsed, toggle];
}

export default function Sidebar({
  route,
  navigate,
  collapsed: controlledCollapsed,
  onToggleCollapsed
}: {
  route: Route;
  navigate: (r: Route) => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const { t } = useI18n();
  const [workspaceMode, setWorkspaceMode] = useWorkspaceMode();
  const [internalCollapsed, internalToggle] = useSidebarCollapsed();
  const collapsed = controlledCollapsed ?? internalCollapsed;
  const toggleCollapsed = onToggleCollapsed ?? internalToggle;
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
    { route: 'overview', label: getLabel('overview'), icon: LayoutDashboard, iconColor: 'text-proof-300' },
    {
      route: 'labels',
      label: getLabel('labels'),
      icon: ScanBarcode,
      iconColor: 'text-info-300',
      badge: ordersInMemory ?? 0,
      badgeTone: 'neutral'
    },
    { route: 'recorder', label: getLabel('recorder'), icon: Video, iconColor: 'text-success-300' },
    {
      route: 'claims',
      label: getLabel('claims'),
      icon: Radar,
      iconColor: 'text-warn-300',
      badge: pendingClaims ?? 0,
      badgeTone: 'danger'
    },
    ...(workspaceMode === 'full'
      ? [{ route: 'money' as Route, label: getLabel('money'), icon: Wallet, iconColor: 'text-proof-300' }]
      : [])
  ];

  const manage: NavEntry[] = [
    { route: 'vault', label: getLabel('vault'), icon: FolderArchive, iconColor: 'text-success-300' },
    ...(workspaceMode === 'full'
      ? [{ route: 'verify' as Route, label: getLabel('verify'), icon: ShieldCheck, iconColor: 'text-info-300' }]
      : []),
    { route: 'pricing', label: getLabel('pricing'), icon: IndianRupee, iconColor: 'text-proof-300' },
    { route: 'settings', label: getLabel('settings'), icon: Settings, iconColor: 'text-slate-400' }
  ];

  const advancedEntries: NavEntry[] = [
    { route: 'money', label: getLabel('money'), icon: Wallet, iconColor: 'text-proof-300' },
    { route: 'verify', label: getLabel('verify'), icon: ShieldCheck, iconColor: 'text-info-300' }
  ];

  return (
    <aside
      data-testid="app-sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden h-dvh shrink-0 flex-col border-r border-line bg-ink-900/95 py-3.5 backdrop-blur-xl transition-[width] duration-200 ease-out md:flex',
        collapsed ? 'w-[68px] px-2.5' : 'w-60 px-3'
      )}
    >
      <div
        className={cn(
          'mb-3 flex shrink-0 items-center border-b border-line/70 pb-3',
          collapsed ? 'flex-col gap-2 px-0' : 'justify-between gap-2 px-2'
        )}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={() => navigate('overview')}
            aria-label={BRAND.legalName}
            title={BRAND.legalName}
            className="flex items-center justify-center rounded-lg p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/60"
          >
            <LogoMark className="h-8 w-8" />
          </button>
        ) : (
          <Logo />
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
          title={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
          data-testid="sidebar-collapse-toggle"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-line hover:bg-ink-800/70 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/60"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
        <div>
          {!collapsed && (
            <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {t('sidebar.groupDaily')}
            </div>
          )}
          <nav className="space-y-1">
            {operate.map((entry) => (
              <NavItem
                key={entry.route}
                entry={entry}
                active={route === entry.route}
                collapsed={collapsed}
                onClick={() => navigate(entry.route)}
              />
            ))}
          </nav>
        </div>
        <div>
          {!collapsed && (
            <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {t('sidebar.groupTools')}
            </div>
          )}
          <nav className="space-y-1">
            {manage.map((entry) => (
              <NavItem
                key={entry.route}
                entry={entry}
                active={route === entry.route}
                collapsed={collapsed}
                onClick={() => navigate(entry.route)}
              />
            ))}
          </nav>
        </div>

        {workspaceMode === 'essentials' && !collapsed && (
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
                    collapsed={collapsed}
                    onClick={() => navigate(entry.route)}
                  />
                ))}
              </nav>
            )}
          </div>
        )}
        {workspaceMode === 'essentials' && collapsed && (
          <nav className="space-y-1 border-t border-line/60 pt-3">
            {advancedEntries.map((entry) => (
              <NavItem
                key={entry.route}
                entry={entry}
                active={route === entry.route}
                collapsed
                onClick={() => navigate(entry.route)}
              />
            ))}
          </nav>
        )}
      </div>

      <div className={cn('mt-auto shrink-0 pt-4', collapsed ? 'space-y-2' : 'space-y-2.5')}>
        {!collapsed && (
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
        )}
        <button
          type="button"
          onClick={() => startWalkthroughTour()}
          data-testid="sidebar-walkthrough-button"
          title={t('sidebar.guideAndTour')}
          aria-label={collapsed ? t('sidebar.guideAndTour') : undefined}
          className={cn(
            'flex w-full items-center rounded-xl border border-line bg-ink-800/40 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-proof-400/40 hover:bg-proof-500/10 hover:text-proof-300',
            collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
          )}
        >
          <Compass className="h-4 w-4 shrink-0 text-proof-400" />
          {!collapsed && <span className="truncate">{t('sidebar.guideAndTour')}</span>}
        </button>
        {!collapsed ? (
          <>
            <div className="glass-soft flex items-center gap-2.5 p-3">
              <ShieldCheck className="h-4 w-4 shrink-0 text-proof-400" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-200">Local-first storage</div>
                <div className="text-[11px] text-slate-500">₹0 server · files stay on this PC</div>
              </div>
            </div>
            <div className="px-3 font-mono text-[11px] text-slate-600">{BRAND.legalName} v1.0.0</div>
          </>
        ) : (
          <div
            title="Local-first storage — ₹0 server · files stay on this PC"
            className="flex items-center justify-center rounded-xl border border-line/60 bg-ink-800/30 py-2 text-proof-400"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
          </div>
        )}
      </div>
    </aside>
  );
}

/** Compact icon rail for small screens with auto-scroll & semantic color coding. */
export function MobileNav({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const pendingClaims = useLiveQuery(
    () => db.claims.where('status').anyOf('pending', 'prepared').count(),
    []
  );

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

  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [route]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const entries: (NavEntry & { iconColor: string })[] = [
    { route: 'overview', label: getLabel('overview'), icon: LayoutDashboard, iconColor: 'text-proof-300' },
    { route: 'labels', label: getLabel('labels'), icon: ScanBarcode, iconColor: 'text-info-300' },
    { route: 'recorder', label: getLabel('recorder'), icon: Video, iconColor: 'text-success-300' },
    {
      route: 'claims',
      label: getLabel('claims'),
      icon: Radar,
      iconColor: 'text-warn-300',
      badge: pendingClaims ?? 0,
      badgeTone: 'danger'
    },
    { route: 'money', label: getLabel('money'), icon: Wallet, iconColor: 'text-proof-300' },
    { route: 'vault', label: getLabel('vault'), icon: FolderArchive, iconColor: 'text-success-300' },
    { route: 'verify', label: getLabel('verify'), icon: ShieldCheck, iconColor: 'text-info-300' },
    { route: 'pricing', label: getLabel('pricing'), icon: IndianRupee, iconColor: 'text-proof-300' },
    { route: 'settings', label: getLabel('settings'), icon: Settings, iconColor: 'text-slate-400' }
  ];

  return (
    <div className="relative border-b border-line bg-ink-900 md:hidden">
      <div
        ref={scrollRef}
        className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 py-1.5 pr-12"
      >
        {entries.map(({ route: r, label, icon: Icon, iconColor, badge }) => {
          const isActive = route === r;
          return (
            <button
              key={r}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => navigate(r)}
              onMouseEnter={() => prefetchRoute(r)}
              onFocus={() => prefetchRoute(r)}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors',
                isActive ? 'text-white' : 'text-slate-400 active:bg-ink-800/70'
              )}
            >
              {isActive && (
                <m.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="absolute inset-0 rounded-xl border border-proof-400/50 bg-proof-500/12 shadow-[0_0_10px_rgba(201,164,92,0.16)]"
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              {isActive && (
                <span className="absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-proof-400" />
              )}
              <Icon className={cn('relative z-10 h-4 w-4 shrink-0', isActive ? iconColor : 'text-slate-500')} />
              <span className="relative z-10">{label}</span>
              {badge !== undefined && badge > 0 && (
                <span className="relative z-10 rounded-full bg-danger-500 px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-pure-white">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {canScrollRight && (
        <button
          type="button"
          aria-label="Scroll more navigation tabs"
          onClick={() => scrollRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
          className="absolute inset-y-0 right-0 flex w-8 items-center justify-end bg-gradient-to-l from-ink-900 via-ink-900/95 to-transparent pr-1 text-slate-400"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
