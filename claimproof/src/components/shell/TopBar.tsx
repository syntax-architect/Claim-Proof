import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  Compass,
  FolderCheck,
  FolderMinus,
  HelpCircle,
  IndianRupee,
  Keyboard,
  Languages,
  Layers,
  LifeBuoy,
  Moon,
  Search,
  Settings2,
  Sun,
  Video,
  WifiOff
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { istDateKey } from '../../lib/dateUtils';
import { FREE_AWBS_PER_DAY, FREE_LABELS_PER_DAY, getTodayUsage } from '../../lib/quota';
import { istDayStartEpoch, navigateTo, ROUTE_LABELS, type Route } from '../../lib/router';
import { cn } from '../../lib/utils';
import { getVaultStatus } from '../../services/vaultWriter';
import { useLicense } from '../../services/licenseService';
import { currentTheme, toggleTheme, type Theme } from '../../lib/theme';
import { useOnlineStatus } from '../../lib/useOnlineStatus';
import { useOfflineAction } from '../../providers/OfflineActionProvider';
import {
  openOnboardingModal,
  openShortcutsModal,
  startWalkthroughTour
} from '../../services/onboardingService';
import { Badge, Kbd, Logo, LogoMark, StatusDot } from '../ui';
import { useI18n, type I18nKey } from '../../lib/i18n';
import { useWorkspaceMode } from '../../lib/workspaceMode';
import { LiveClock } from './LiveClock';

function QuotaChip({
  icon: Icon,
  label,
  used,
  limit
}: {
  icon: typeof Layers;
  label: string;
  used: number;
  limit: number | null;
}) {
  const nearLimit = limit !== null && used >= limit * 0.8;
  const limitLabel = limit === null ? '∞' : limit;
  return (
    <div
      title={`${used}/${limitLabel} ${label}`}
      aria-label={`${used} of ${limitLabel} ${label}`}
      className={cn(
        'glass-soft hidden h-9 items-center gap-1.5 px-2.5 sm:flex 2xl:px-3',
        nearLimit && 'border-warn-500/40'
      )}
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', nearLimit ? 'text-warn-400' : 'text-proof-400')} />
      <div className="leading-tight">
        <div className="whitespace-nowrap font-mono text-xs font-semibold text-slate-200 mono-tabular">
          {used}
          <span className="text-slate-500">/{limitLabel}</span>
        </div>
        <div className="hidden text-[11px] tracking-normal text-slate-500 2xl:block">
          {label}
        </div>
      </div>
    </div>
  );
}

export default function TopBar({ route }: { route: Route }) {
  const license = useLicense();
  const usage = useLiveQuery(() => getTodayUsage(), []);
  const online = useOnlineStatus();
  const { openOfflineModal } = useOfflineAction();
  const [theme, setTheme] = useState<Theme>(() => currentTheme());
  const [helpOpen, setHelpOpen] = useState(false);
  const helpRef = useRef<HTMLDivElement>(null);
  const vaultStatus = useLiveQuery(() => getVaultStatus(), []);
  const { lang, toggleLang, t } = useI18n();
  const [workspaceMode, setWorkspaceMode] = useWorkspaceMode();

  /* Keep the toggle icon in sync when the theme changes from the command palette. */
  useEffect(() => {
    const sync = () => setTheme(currentTheme());
    window.addEventListener('cp-theme-changed', sync);
    return () => window.removeEventListener('cp-theme-changed', sync);
  }, []);

  /* Close Help dropdown on outside click or Escape. */
  useEffect(() => {
    if (!helpOpen) return;
    const onDown = (e: MouseEvent) => {
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) {
        setHelpOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelpOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [helpOpen]);

  const recordingsToday = useLiveQuery(
    () => db.recordings.where('startedAt').aboveOrEqual(istDayStartEpoch()).count(),
    [istDateKey()]
  );

  const planBadge =
    license.plan === 'free'
      ? t('topbar.planFree')
      : license.plan === 'starter'
        ? t('topbar.planStarter')
        : license.plan === 'claimradar'
          ? t('topbar.planPro')
          : t('topbar.planWarehouse');

  const routeKey = `nav.${route}` as I18nKey;
  let routeLabel = ROUTE_LABELS[route];
  try {
    const localized = t(routeKey);
    if (localized && localized !== routeKey) {
      routeLabel = localized;
    }
  } catch {
    // fallback to default
  }

  return (
    <header className="border-b border-line bg-ink-950/95 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="md:hidden">
            <LogoMark size={30} className="sm:hidden" />
            <Logo className="hidden sm:flex" />
          </div>
          <div className="hidden min-w-0 md:flex md:items-center">
            <span className="whitespace-nowrap font-display text-base font-bold tracking-tight text-white">
              {routeLabel}
            </span>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('cp-open-search'))}
            className="glass-soft hidden h-9 min-w-[140px] items-center gap-2 px-3 text-slate-400 transition-colors hover:border-line-bright hover:text-slate-200 md:flex xl:min-w-[168px]"
            title={t('topbar.searchTooltip')}
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="flex-1 text-left text-xs">{t('topbar.search')}</span>
            <Kbd>⌃K</Kbd>
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('cp-open-search'))}
            aria-label={t('topbar.searchTooltip')}
            className="glass-soft flex h-10 w-10 shrink-0 items-center justify-center text-info-300 md:hidden"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setWorkspaceMode(workspaceMode === 'essentials' ? 'full' : 'essentials')}
            title={
              workspaceMode === 'essentials' ? t('workspace.dailyMode') : t('workspace.allTools')
            }
            data-testid="topbar-workspace-mode-pill"
            className={cn(
              'glass-soft hidden h-9 shrink-0 items-center gap-1.5 px-2.5 text-[11px] font-semibold transition-colors xl:flex',
              workspaceMode === 'full'
                ? 'border-proof-400/45 text-proof-300'
                : 'text-slate-300 hover:border-line-bright hover:text-white'
            )}
          >
            <Layers className="h-3.5 w-3.5 text-proof-400" aria-hidden="true" />
            <span>
              {workspaceMode === 'essentials' ? t('workspace.dailyMode') : t('workspace.allTools')}
            </span>
          </button>

          {/* Language Switch Button */}
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t('topbar.langToggle')}
            title={t('topbar.langToggle')}
            data-testid="language-switch-button"
            className="glass-soft flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-xs font-semibold text-slate-300 transition-colors hover:text-proof-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-400"
          >
            <Languages className="h-3.5 w-3.5 text-info-300" />
            <span className="font-sans text-[11px]">{lang === 'en' ? 'हिन्दी' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => toggleTheme(t))}
            aria-label="Toggle light / dark theme"
            title={theme === 'dark' ? t('topbar.themeDark') : t('topbar.themeLight')}
            className="glass-soft flex h-10 w-10 shrink-0 items-center justify-center text-slate-300 transition-colors hover:text-proof-300"
          >
            <AnimatePresence mode="wait" initial={false}>
              <m.span
                key={theme}
                initial={{ rotate: -80, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 80, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </m.span>
            </AnimatePresence>
          </button>

          <QuotaChip
            icon={Layers}
            label={t('topbar.labelsToday')}
            used={usage?.labelsCropped ?? 0}
            limit={license.plan === 'free' ? FREE_LABELS_PER_DAY : null}
          />
          <QuotaChip
            icon={Video}
            label={t('topbar.videosToday')}
            used={recordingsToday ?? 0}
            limit={license.plan === 'free' ? FREE_AWBS_PER_DAY : null}
          />

          <div
            className="glass-soft hidden items-center gap-2 px-3 py-1.5 lg:flex"
            title="On-disk vault status"
          >
            {vaultStatus === 'connected' ? (
              <FolderCheck className="h-3.5 w-3.5 text-proof-400" />
            ) : (
              <FolderMinus className="h-3.5 w-3.5 text-slate-500" />
            )}
            <span className="text-[11px] text-slate-400">
              {vaultStatus === 'connected'
                ? t('topbar.vaultConnected')
                : vaultStatus === 'downloads'
                  ? t('topbar.vaultDownloads')
                  : t('topbar.vaultOff')}
            </span>
          </div>

          {/* Interactive Offline Badge — click to see what still works offline */}
          {!online && (
            <button
              type="button"
              onClick={() =>
                openOfflineModal({
                  actionLabel: t('topbar.offline')
                })
              }
              title={t('offline.badgeHint')}
              data-testid="topbar-offline-badge"
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-warn-500/40 bg-warn-500/12 px-2.5 text-[11px] font-semibold text-warn-300 transition-colors hover:bg-warn-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warn-400"
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('topbar.offline')}</span>
            </button>
          )}

          {/* Help & Walkthrough Menu — anytime access to tour, setup & shortcuts */}
          <div ref={helpRef} className="relative">
            <button
              type="button"
              onClick={() => setHelpOpen((o) => !o)}
              aria-label={t('topbar.help')}
              aria-expanded={helpOpen}
              aria-haspopup="menu"
              title={t('topbar.help')}
              data-testid="topbar-help-button"
              className={cn(
                'glass-soft flex h-10 w-10 shrink-0 items-center justify-center text-slate-300 transition-colors hover:text-proof-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-400',
                helpOpen && 'border-proof-400/50 text-proof-300'
              )}
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <AnimatePresence>
              {helpOpen && (
                <m.div
                  role="menu"
                  data-testid="topbar-help-menu"
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="glass border-line-bright absolute right-0 top-11 z-50 w-64 rounded-2xl bg-ink-950/98 p-1.5 shadow-2xl backdrop-blur-xl"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="help-menu-tour"
                    onClick={() => {
                      setHelpOpen(false);
                      startWalkthroughTour();
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-ink-800"
                  >
                    <Compass className="mt-0.5 h-4 w-4 shrink-0 text-proof-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">{t('topbar.helpTour')}</div>
                      <div className="text-[11px] text-slate-400">{t('topbar.helpTourSub')}</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="help-menu-setup"
                    onClick={() => {
                      setHelpOpen(false);
                      openOnboardingModal();
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-ink-800"
                  >
                    <Settings2 className="mt-0.5 h-4 w-4 shrink-0 text-info-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {t('topbar.helpSetup')}
                      </div>
                      <div className="text-[11px] text-slate-400">{t('topbar.helpSetupSub')}</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="help-menu-shortcuts"
                    onClick={() => {
                      setHelpOpen(false);
                      openShortcutsModal();
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-ink-800"
                  >
                    <Keyboard className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {t('topbar.helpShortcuts')}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {t('topbar.helpShortcutsSub')}
                      </div>
                    </div>
                  </button>
                  <div className="my-1 border-t border-line" />
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="help-menu-support"
                    onClick={() => {
                      setHelpOpen(false);
                      navigateTo('support');
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-ink-800"
                  >
                    <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {t('topbar.helpSupport')}
                      </div>
                      <div className="text-[11px] text-slate-400">{t('topbar.helpSupportSub')}</div>
                    </div>
                  </button>
                </m.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('pricing')}
            className={cn(
              'glass-soft flex h-10 shrink-0 items-center gap-1.5 px-2.5 transition-colors hover:border-line-bright sm:h-auto sm:gap-2 sm:px-3 sm:py-1.5',
              license.plan === 'free'
                ? 'border-warn-500/40 bg-warn-500/10'
                : 'border-success-500/40 bg-success-500/10'
            )}
            title="License"
          >
            <StatusDot tone={license.plan === 'free' ? 'warn' : 'success'} />
            <span className="text-[11px] font-semibold text-slate-200">{planBadge}</span>
            {license.demo && <Badge tone="warn">{t('topbar.demoBadge')}</Badge>}
            {license.plan === 'free' && <IndianRupee className="h-3 w-3 text-warn-300" />}
          </button>

          <LiveClock />
        </div>
      </div>
    </header>
  );
}
