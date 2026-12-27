import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { isFeatureEnabled } from '../config/featureFlags';
import { useI18n } from '../lib/i18n';
import { OfflineActionModal } from '../components/ui/OfflineActionModal';
import { useToast } from '../components/ui';

export interface OfflineActionOptions {
  /** Human-readable name of the online-only action attempted. */
  actionLabel: string;
  /** Optional contextual explanation shown inside the modal. */
  customNote?: string;
  /** Optional callback executed immediately when connectivity returns on Retry. */
  onRetryOnline?: () => void;
  /** Optional offline fallback button (e.g. copy text offline). */
  fallbackAction?: {
    label: string;
    onClick: () => void;
  };
  /** Offer direct jump to offline ES256 license key entry. */
  showOfflineKeyHint?: boolean;
  onOpenOfflineKey?: () => void;
}

interface OfflineActionContextValue {
  isOnline: () => boolean;
  openOfflineModal: (opts: OfflineActionOptions) => void;
  closeOfflineModal: () => void;
  /**
   * Runs `action` immediately when online; otherwise intercepts cleanly and
   * opens the OfflineActionModal (gated by `offlineActionModal` feature flag).
   * Returns true if the action was allowed to run online, false if intercepted.
   */
  guardOnlineAction: (opts: OfflineActionOptions, action: () => void) => boolean;
}

const OfflineActionContext = createContext<OfflineActionContextValue | null>(null);

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export function OfflineActionProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const toast = useToast();
  const [modalOpts, setModalOpts] = useState<OfflineActionOptions | null>(null);

  const openOfflineModal = useCallback((opts: OfflineActionOptions) => {
    setModalOpts(opts);
  }, []);

  const closeOfflineModal = useCallback(() => {
    setModalOpts(null);
  }, []);

  const guardOnlineAction = useCallback(
    (opts: OfflineActionOptions, action: () => void): boolean => {
      if (isBrowserOnline() || !isFeatureEnabled('offlineActionModal')) {
        action();
        return true;
      }
      setModalOpts({ ...opts, onRetryOnline: opts.onRetryOnline ?? action });
      return false;
    },
    []
  );

  const handleRetry = useCallback(() => {
    if (!isBrowserOnline()) {
      toast.warn(t('offline.stillOfflineToast'));
      return;
    }
    const retryFn = modalOpts?.onRetryOnline;
    setModalOpts(null);
    if (retryFn) {
      toast.success(t('offline.backOnlineToast'));
      retryFn();
    }
  }, [modalOpts, t, toast]);

  const value = useMemo<OfflineActionContextValue>(
    () => ({
      isOnline: isBrowserOnline,
      openOfflineModal,
      closeOfflineModal,
      guardOnlineAction
    }),
    [openOfflineModal, closeOfflineModal, guardOnlineAction]
  );

  return (
    <OfflineActionContext.Provider value={value}>
      {children}
      <OfflineActionModal
        open={Boolean(modalOpts)}
        actionLabel={modalOpts?.actionLabel ?? ''}
        customNote={modalOpts?.customNote}
        onClose={closeOfflineModal}
        onRetry={handleRetry}
        fallbackAction={modalOpts?.fallbackAction}
        showOfflineKeyHint={modalOpts?.showOfflineKeyHint}
        onOpenOfflineKey={modalOpts?.onOpenOfflineKey}
      />
    </OfflineActionContext.Provider>
  );
}

export function useOfflineAction(): OfflineActionContextValue {
  const ctx = useContext(OfflineActionContext);
  if (!ctx) {
    // Graceful fallback when a component is rendered in isolation (e.g. unit tests)
    return {
      isOnline: isBrowserOnline,
      openOfflineModal: () => {},
      closeOfflineModal: () => {},
      guardOnlineAction: (_opts, action) => {
        action();
        return true;
      }
    };
  }
  return ctx;
}
