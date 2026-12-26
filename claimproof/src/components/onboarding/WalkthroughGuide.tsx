/* Calm, non-blocking first-time walkthrough banner and 5-step guided tour coachmark.
 * Never blocks the user on load; can be dismissed immediately or replayed anytime from Help (?),
 * Sidebar, Command Palette, or Settings.
 */

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  FolderArchive,
  LayoutDashboard,
  Radar,
  ScanBarcode,
  Settings2,
  Video,
  X,
  type LucideIcon
} from 'lucide-react';
import { isFeatureEnabled } from '../../config/featureFlags';
import { useI18n, type I18nKey } from '../../lib/i18n';
import type { Route } from '../../lib/router';
import { TRANSITION_DEFAULT } from '../../lib/motion';
import { Button } from '../ui';

export interface TourStepConfig {
  route: Route;
  icon: LucideIcon;
  titleKey: I18nKey;
  bodyKey: I18nKey;
}

export const WALKTHROUGH_STEPS: TourStepConfig[] = [
  {
    route: 'overview',
    icon: LayoutDashboard,
    titleKey: 'walkthrough.step1Title',
    bodyKey: 'walkthrough.step1Body'
  },
  {
    route: 'labels',
    icon: ScanBarcode,
    titleKey: 'walkthrough.step2Title',
    bodyKey: 'walkthrough.step2Body'
  },
  {
    route: 'recorder',
    icon: Video,
    titleKey: 'walkthrough.step3Title',
    bodyKey: 'walkthrough.step3Body'
  },
  {
    route: 'claims',
    icon: Radar,
    titleKey: 'walkthrough.step4Title',
    bodyKey: 'walkthrough.step4Body'
  },
  {
    route: 'vault',
    icon: FolderArchive,
    titleKey: 'walkthrough.step5Title',
    bodyKey: 'walkthrough.step5Body'
  }
];

export interface WalkthroughBannerProps {
  visible: boolean;
  onStartTour: () => void;
  onOpenSetup: () => void;
  onDismiss: () => void;
}

export function WalkthroughBanner({
  visible,
  onStartTour,
  onOpenSetup,
  onDismiss
}: WalkthroughBannerProps) {
  const { t } = useI18n();
  if (!visible || !isFeatureEnabled('calmWalkthrough')) return null;

  return (
    <div
      data-testid="walkthrough-banner"
      role="region"
      aria-label={t('walkthrough.bannerTitle')}
      className="glass-soft flex flex-col gap-3 rounded-2xl border border-proof-500/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-proof-500/25 bg-proof-500/10 text-proof-300">
          <Compass className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white">{t('walkthrough.bannerTitle')}</div>
          <div className="text-xs text-slate-400">{t('walkthrough.bannerSub')}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        <Button
          variant="primary"
          size="xs"
          icon={Compass}
          onClick={onStartTour}
          data-testid="walkthrough-banner-start"
        >
          {t('walkthrough.bannerStart')}
        </Button>
        <Button
          variant="secondary"
          size="xs"
          icon={Settings2}
          onClick={onOpenSetup}
          data-testid="walkthrough-banner-setup"
        >
          {t('walkthrough.bannerSetup')}
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={onDismiss}
          data-testid="walkthrough-banner-dismiss"
        >
          {t('walkthrough.bannerDismiss')}
        </Button>
      </div>
    </div>
  );
}

export interface WalkthroughCoachmarkProps {
  open: boolean;
  step: number;
  onStepChange: (nextStep: number) => void;
  onClose: () => void;
  onComplete: () => void;
  onOpenSetup: () => void;
  navigate: (route: Route) => void;
}

export function WalkthroughCoachmark({
  open,
  step,
  onStepChange,
  onClose,
  onComplete,
  onOpenSetup,
  navigate
}: WalkthroughCoachmarkProps) {
  const { t } = useI18n();
  const safeIndex = Math.max(0, Math.min(WALKTHROUGH_STEPS.length - 1, step));
  const current = WALKTHROUGH_STEPS[safeIndex];
  const Icon = current.icon;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === WALKTHROUGH_STEPS.length - 1;

  // Navigate to the active step's screen only when tour opens or step changes
  useEffect(() => {
    if (open) {
      navigate(current.route);
    }
  }, [open, current.route, navigate]);

  // Keyboard support: Escape closes, ArrowRight/ArrowLeft step through
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (!inField && e.key === 'ArrowRight' && !isLast) {
        onStepChange(safeIndex + 1);
      } else if (!inField && e.key === 'ArrowLeft' && !isFirst) {
        onStepChange(safeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isFirst, isLast, safeIndex, onClose, onStepChange]);

  if (!isFeatureEnabled('calmWalkthrough')) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          data-testid="walkthrough-coachmark"
          role="dialog"
          aria-modal="false"
          aria-label={t(current.titleKey)}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={TRANSITION_DEFAULT}
          className="glass border-line-bright fixed bottom-4 right-4 z-50 w-[min(23rem,calc(100vw-2rem))] rounded-2xl bg-ink-950/95 p-4 shadow-2xl backdrop-blur-xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-proof-500/30 bg-proof-500/12 text-proof-300">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-proof-300">
                  {t('walkthrough.stepCounter', {
                    current: safeIndex + 1,
                    total: WALKTHROUGH_STEPS.length
                  })}
                </div>
                <h2 className="font-display text-sm font-bold text-white">{t(current.titleKey)}</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('walkthrough.skip')}
              data-testid="walkthrough-close"
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-ink-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <p className="mt-3 text-xs leading-relaxed text-slate-300">{t(current.bodyKey)}</p>

          {/* Subtle progress dots */}
          <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
            {WALKTHROUGH_STEPS.map((s, idx) => (
              <span
                key={s.route}
                className={
                  idx <= safeIndex
                    ? 'h-1 flex-1 rounded-full bg-proof-500 transition-colors'
                    : 'h-1 flex-1 rounded-full bg-ink-700 transition-colors'
                }
              />
            ))}
          </div>

          {/* Footer controls */}
          <div className="mt-4 flex items-center justify-between gap-2">
            <div>
              {!isFirst ? (
                <Button
                  variant="ghost"
                  size="xs"
                  icon={ArrowLeft}
                  onClick={() => onStepChange(safeIndex - 1)}
                  data-testid="walkthrough-prev"
                >
                  {t('walkthrough.back')}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={onClose}
                  data-testid="walkthrough-skip"
                >
                  {t('walkthrough.skip')}
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isLast && (
                <Button
                  variant="secondary"
                  size="xs"
                  icon={Settings2}
                  onClick={() => {
                    onComplete();
                    onOpenSetup();
                  }}
                  data-testid="walkthrough-open-setup"
                >
                  {t('walkthrough.openSetupAfter')}
                </Button>
              )}
              {isLast ? (
                <Button
                  variant="primary"
                  size="xs"
                  icon={CheckCircle2}
                  onClick={onComplete}
                  data-testid="walkthrough-finish"
                >
                  {t('walkthrough.finish')}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="xs"
                  iconRight={ArrowRight}
                  onClick={() => onStepChange(safeIndex + 1)}
                  data-testid="walkthrough-next"
                >
                  {t('walkthrough.next')}
                </Button>
              )}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
