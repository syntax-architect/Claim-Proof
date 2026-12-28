import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { domAnimation, LazyMotion, m, MotionConfig } from 'framer-motion';
import { LoadingSkeleton, ToastProvider, useToast } from './components/ui';
import { DbRecoveryDialog } from './components/ui/DbRecoveryDialog';
import { I18nProvider, useI18n } from './lib/i18n';
import { syncLicenseIfDue } from './services/licenseService';
import { completeOAuthCallbackIfPresent } from './services/accountAuthService';
import { setupSwUpdateListener } from './lib/swUpdate';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import {
  completeTour,
  getOnboardingState,
  saveTourProgress
} from './services/onboardingService';
import Sidebar, { MobileNav, useSidebarCollapsed } from './components/shell/Sidebar';
import TopBar from './components/shell/TopBar';
import { startHidListener } from './lib/hidScanner';
import { scheduleIdlePrefetch } from './lib/routePrefetch';
import OverviewPage from './pages/OverviewPage';
import { ClaimUrgencyAlertBanner } from './components/claims/ClaimUrgencyAlertBanner';
import Footer from './components/shell/Footer';

const SmartLabelWorkbench = lazy(() => import('./components/smartlabel/SmartLabelWorkbench'));
const VideoRecorderStation = lazy(() =>
  import('./components/recorder/VideoRecorderStation').then((m) => ({
    default: m.VideoRecorderStation
  }))
);
const ClaimRadarDashboard = lazy(() =>
  import('./components/claims/ClaimRadarDashboard').then((m) => ({
    default: m.ClaimRadarDashboard
  }))
);
const MoneyPage = lazy(() => import('./pages/MoneyPage'));
const VaultPage = lazy(() => import('./pages/VaultPage'));
const VerifyProofPage = lazy(() => import('./pages/VerifyProofPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ScannerTestPage = lazy(() => import('./pages/ScannerTestPage'));
import NotFoundPage from './pages/NotFoundPage';
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const RefundPolicyPage = lazy(() => import('./pages/RefundPolicyPage'));
const SupportPage = lazy(() => import('./pages/SupportPage'));

const PhoneCompanionPage = lazy(() => import('./pages/PhoneCompanionPage'));
const OnboardingModal = lazy(() =>
  import('./components/onboarding/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
import { WalkthroughCoachmark } from './components/onboarding/WalkthroughGuide';
const CommandPalette = lazy(() =>
  import('./components/shell/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const GlobalEvidenceSearchModal = lazy(() =>
  import('./components/search/GlobalEvidenceSearchModal').then((m) => ({
    default: m.GlobalEvidenceSearchModal
  }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/shell/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal
  }))
);
import { PaywallModal } from './components/paywall/PaywallModal';
import {
  clearPaymentReturnParams,
  parsePaymentReturnParams,
  PaymentStatusModal,
  type PaymentStatusState
} from './components/paywall/PaymentStatusModal';
import { PaywallProvider, usePaywall } from './providers/PaywallProvider';
import { OfflineActionProvider } from './providers/OfflineActionProvider';
import { isFeatureEnabled } from './config/featureFlags';
import { useHashRoute, type Route } from './lib/router';
import { useRouteSeo } from './lib/seo';
import { UpdatePrompt } from './components/pwa/UpdatePrompt';
import { fadeUp } from './lib/motion';

function SkipLink() {
  const { t } = useI18n();
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-xl focus:border focus:border-proof-400 focus:bg-ink-950 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-proof-300 focus:shadow-xl"
    >
      {t('a11y.skipToContent')}
    </a>
  );
}

const G_CHORD_ROUTES: Record<string, Route> = {
  o: 'overview',
  l: 'labels',
  r: 'recorder',
  c: 'claims',
  v: 'vault',
  s: 'settings'
};

function RouteFallback() {
  return (
    <div className="space-y-4 py-2" aria-busy="true">
      <div className="glass p-6">
        <LoadingSkeleton variant="card" lines={2} ariaLabel="Loading view..." />
      </div>
      <div className="glass p-6">
        <LoadingSkeleton variant="table" lines={4} ariaLabel="Loading content..." />
      </div>
    </div>
  );
}

export function CurrentPage({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  const page = (() => {
    switch (route) {
      case 'labels':
        return <SmartLabelWorkbench />;
      case 'recorder':
        return <VideoRecorderStation />;
      case 'claims':
        return <ClaimRadarDashboard />;
      case 'money':
        return <MoneyPage navigate={navigate} />;
      case 'vault':
        return <VaultPage />;
      case 'verify':
        return <VerifyProofPage />;
      case 'pricing':
        return <PricingPage />;
      case 'settings':
        return <SettingsPage />;
      case 'scanner-test':
        return <ScannerTestPage navigate={navigate} />;
      case 'privacy':
        return <PrivacyPolicyPage navigate={navigate} />;
      case 'terms':
        return <TermsPage navigate={navigate} />;
      case 'refund':
        return <RefundPolicyPage navigate={navigate} />;
      case 'support':
        return <SupportPage navigate={navigate} />;
      case 'pair':
        return <PhoneCompanionPage onBackToApp={() => navigate('overview')} />;
      case 'overview':
        return <OverviewPage navigate={navigate} />;
      case 'not-found':
      case '404':
      default:
        return <NotFoundPage navigate={navigate} />;
    }
  })();

  return <Suspense fallback={<RouteFallback />}>{page}</Suspense>;
}

function LicenseSyncListener() {
  const { t } = useI18n();
  const toast = useToast();

  useEffect(() => {
    const onRevoked = (ev: Event) => {
      const detail = (ev as CustomEvent<{ reason?: string }>).detail;
      toast.error(t('license.revokedNotice'), detail?.reason);
    };
    const onSeatLimit = (ev: Event) => {
      const detail = (ev as CustomEvent<{ maxSeats?: number }>).detail;
      toast.warn(
        t('license.seatLimitNotice').replace('{maxSeats}', String(detail?.maxSeats ?? 1))
      );
    };
    window.addEventListener('cp-license-revoked', onRevoked);
    window.addEventListener('cp-license-seat-limit', onSeatLimit);
    const timer = window.setTimeout(() => {
      void syncLicenseIfDue();
    }, 3000);
    return () => {
      window.removeEventListener('cp-license-revoked', onRevoked);
      window.removeEventListener('cp-license-seat-limit', onSeatLimit);
      window.clearTimeout(timer);
    };
  }, [t, toast]);

  return null;
}

function PaymentReturnListener({ navigate }: { navigate: (r: Route) => void }) {
  const { openPaywall } = usePaywall();
  const [returnState, setReturnState] = useState<PaymentStatusState | null>(null);

  useEffect(() => {
    if (!isFeatureEnabled('paymentStatusModals')) return;
    const parsed = parsePaymentReturnParams();
    if (!parsed) return;
    clearPaymentReturnParams();
    setReturnState({
      kind: parsed.kind,
      plan: parsed.plan,
      paymentId: parsed.paymentId,
      onPasteKey: () => openPaywall({ plan: parsed.plan ?? 'claimradar' }),
      onViewPlans: () => navigate('pricing'),
      onRetry: () => openPaywall({ plan: parsed.plan ?? 'claimradar' })
    });
  }, [navigate, openPaywall]);

  return (
    <PaymentStatusModal
      state={returnState}
      onClose={() => setReturnState(null)}
    />
  );
}

function OAuthCallbackListener() {
  const toast = useToast();
  useEffect(() => {
    void completeOAuthCallbackIfPresent().then((result) => {
      if (result.error) {
        toast.error(
          'Google sign-in did not complete',
          'Please try signing in again, or use Email OTP instead.'
        );
      }
    });
  }, [toast]);
  return null;
}

function SwUpdateListener() {
  const toast = useToast();
  const { t } = useI18n();
  useEffect(() => {
    return setupSwUpdateListener(() => {
      toast.info(t('sw.updateTitle'), t('sw.updateMessage'));
    });
  }, [toast, t]);
  return null;
}

export default function App() {
  const [route, navigate] = useHashRoute();
  const [sidebarCollapsed, toggleSidebarCollapsed] = useSidebarCollapsed();
  useRouteSeo(route);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  // Idle-time prefetch for core workflows (non-blocking)
  useEffect(() => {
    return scheduleIdlePrefetch([
      'labels',
      'recorder',
      'claims',
      'vault',
      'money',
      'pricing',
      'settings'
    ]);
  }, []);

  // Listen for on-demand walkthrough, setup guide, and shortcuts events
  // (Never auto-pop a blocking modal on first load — Overview shows a calm optional banner instead.)
  useEffect(() => {
    let mounted = true;
    const onOpenOnboarding = () => setOnboardingOpen(true);
    const onOpenShortcuts = () => setShortcutsOpen((o) => !o);
    const onStartTour = () => {
      void getOnboardingState().then((s) => {
        if (!mounted) return;
        setTourStep(s.tourCompleted ? 0 : Math.max(0, s.tourStep ?? 0));
        setTourOpen(true);
      });
    };

    window.addEventListener('cp-open-onboarding', onOpenOnboarding);
    window.addEventListener('cp-open-shortcuts', onOpenShortcuts);
    window.addEventListener('cp-start-walkthrough', onStartTour);
    return () => {
      mounted = false;
      window.removeEventListener('cp-open-onboarding', onOpenOnboarding);
      window.removeEventListener('cp-open-shortcuts', onOpenShortcuts);
      window.removeEventListener('cp-start-walkthrough', onStartTour);
    };
  }, []);

  const handleTourStepChange = useCallback((nextStep: number) => {
    setTourStep(nextStep);
    void saveTourProgress(nextStep);
  }, []);

  const handleTourClose = useCallback(() => {
    setTourOpen(false);
  }, []);

  const handleTourComplete = useCallback(() => {
    setTourOpen(false);
    setTourStep(0);
    void completeTour();
  }, []);

  const routeRef = useRef(route);
  routeRef.current = route;
  const onboardingOpenRef = useRef(onboardingOpen);
  onboardingOpenRef.current = onboardingOpen;
  const paletteOpenRef = useRef(paletteOpen);
  paletteOpenRef.current = paletteOpen;
  const searchOpenRef = useRef(searchOpen);
  searchOpenRef.current = searchOpen;
  const anyModalOpenRef = useRef(false);
  anyModalOpenRef.current = onboardingOpen || paletteOpen || searchOpen || shortcutsOpen;
  const gChordTimerRef = useRef<number | null>(null);
  const gChordActiveRef = useRef(false);

  useEffect(() => {
    const clearGChord = () => {
      gChordActiveRef.current = false;
      if (gChordTimerRef.current !== null) {
        window.clearTimeout(gChordTimerRef.current);
        gChordTimerRef.current = null;
      }
    };

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (inEditable || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '?' && !onboardingOpenRef.current && !paletteOpenRef.current && !searchOpenRef.current) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }

      if (anyModalOpenRef.current) {
        clearGChord();
        return;
      }

      const lower = e.key.toLowerCase();
      if (gChordActiveRef.current && G_CHORD_ROUTES[lower]) {
        e.preventDefault();
        clearGChord();
        navigate(G_CHORD_ROUTES[lower]);
        return;
      }
      if (lower === 'g') {
        gChordActiveRef.current = true;
        if (gChordTimerRef.current !== null) window.clearTimeout(gChordTimerRef.current);
        gChordTimerRef.current = window.setTimeout(clearGChord, 1200);
      } else {
        clearGChord();
      }
    };
    const onOpenPalette = () => setPaletteOpen(true);
    const onOpenSearch = (e: Event) => {
      const customEvent = e as CustomEvent<{ query?: string }>;
      setSearchQuery(customEvent.detail?.query ?? '');
      setSearchOpen(true);
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('cp-open-palette', onOpenPalette);
    window.addEventListener('cp-open-search', onOpenSearch);

    // Global barcode laser gun listener outside recorder station & scanner test
    const hid = startHidListener((code) => {
      if (
        routeRef.current !== 'recorder' &&
        routeRef.current !== 'scanner-test' &&
        !onboardingOpenRef.current
      ) {
        setSearchQuery(code);
        setSearchOpen(true);
      }
    });

    return () => {
      clearGChord();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('cp-open-palette', onOpenPalette);
      window.removeEventListener('cp-open-search', onOpenSearch);
      hid.stop();
    };
  }, [navigate]);

  if (route === 'pair') {
    return (
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          <I18nProvider>
            <ToastProvider>
              <ErrorBoundary level="page" resetKey={route}>
                <Suspense fallback={null}>
                  <PhoneCompanionPage onBackToApp={() => navigate('overview')} />
                </Suspense>
              </ErrorBoundary>
            </ToastProvider>
          </I18nProvider>
        </MotionConfig>
      </LazyMotion>
    );
  }

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
      <I18nProvider>
        <ToastProvider>
          <OfflineActionProvider>
            <PaywallProvider>
              <LicenseSyncListener />
              <PaymentReturnListener navigate={navigate} />
      <OAuthCallbackListener />
      <SwUpdateListener />
              <DbRecoveryDialog />
            <SkipLink />
            <div className="flex h-full min-h-screen">
              <Sidebar
                route={route}
                navigate={navigate}
                collapsed={sidebarCollapsed}
                onToggleCollapsed={toggleSidebarCollapsed}
              />
              <div
                className={`flex min-w-0 flex-1 flex-col transition-[padding-left] duration-200 ease-out ${
                  sidebarCollapsed ? 'md:pl-[68px]' : 'md:pl-60'
                }`}
              >
                {/* Sticky shell cluster: header, urgency banner and tab rail move as one,
                    so the tab rail can never slide beneath the header when scrolling. */}
                <div className="sticky top-0 z-40 bg-ink-950">
                  <TopBar route={route} />
                  <ClaimUrgencyAlertBanner navigate={navigate} />
                  <MobileNav route={route} navigate={navigate} />
                </div>
                <main
                  id="main-content"
                  tabIndex={-1}
                  className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-6 focus:outline-none sm:px-6 lg:px-8"
                >
                  <ErrorBoundary level="page" resetKey={route}>
                    <m.div
                      key={route}
                      variants={fadeUp}
                      initial="hidden"
                      animate="visible"
                    >
                      <CurrentPage route={route} navigate={navigate} />
                    </m.div>
                  </ErrorBoundary>
                </main>
                <Footer navigate={navigate} />
              </div>
            </div>
            <PaywallModal />
            {onboardingOpen && (
              <Suspense fallback={null}>
                <OnboardingModal
                  open={onboardingOpen}
                  onClose={() => setOnboardingOpen(false)}
                  navigate={navigate}
                />
              </Suspense>
            )}
            {tourOpen && (
              <WalkthroughCoachmark
                open={tourOpen}
                step={tourStep}
                onStepChange={handleTourStepChange}
                onClose={handleTourClose}
                onComplete={handleTourComplete}
                onOpenSetup={() => setOnboardingOpen(true)}
                navigate={navigate}
              />
            )}
            {paletteOpen && (
              <Suspense fallback={null}>
                <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
              </Suspense>
            )}
            {searchOpen && (
              <Suspense fallback={null}>
                <GlobalEvidenceSearchModal
                  open={searchOpen}
                  onClose={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  initialQuery={searchQuery}
                />
              </Suspense>
            )}
            {shortcutsOpen && (
              <Suspense fallback={null}>
                <KeyboardShortcutsModal
                  open={shortcutsOpen}
                  onClose={() => setShortcutsOpen(false)}
                />
              </Suspense>
            )}
            <UpdatePrompt />
          </PaywallProvider>
          </OfflineActionProvider>
        </ToastProvider>
      </I18nProvider>
    </MotionConfig>
  </LazyMotion>
  );
}
