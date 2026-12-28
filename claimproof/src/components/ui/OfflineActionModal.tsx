import { CheckCircle2, KeyRound, RefreshCw, WifiOff } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { Button, Modal } from './index';

export interface OfflineActionModalProps {
  open: boolean;
  actionLabel: string;
  customNote?: string;
  onClose: () => void;
  onRetry: () => void;
  fallbackAction?: {
    label: string;
    onClick: () => void;
  };
  showOfflineKeyHint?: boolean;
  onOpenOfflineKey?: () => void;
}

/**
 * Industry-standard plain-language modal shown whenever the user triggers an
 * online-only action (checkout, WhatsApp link, account OTP/sync, phone pairing,
 * external policy links) while disconnected. Clearly reassures sellers that
 * local-first workflows continue running offline with zero data loss.
 */
export function OfflineActionModal({
  open,
  actionLabel,
  customNote,
  onClose,
  onRetry,
  fallbackAction,
  showOfflineKeyHint,
  onOpenOfflineKey
}: OfflineActionModalProps) {
  const { t } = useI18n();

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={WifiOff}
      title={t('offline.modalTitle')}
      subtitle={t('offline.modalSubtitle')}
      width="md"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.close')}
          </Button>
          {fallbackAction && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onClose();
                fallbackAction.onClick();
              }}
            >
              {fallbackAction.label}
            </Button>
          )}
          {showOfflineKeyHint && onOpenOfflineKey && (
            <Button
              variant="secondary"
              size="sm"
              icon={KeyRound}
              onClick={() => {
                onClose();
                window.setTimeout(() => onOpenOfflineKey(), 0);
              }}
            >
              {t('offline.useKeyOffline')}
            </Button>
          )}
          <Button variant="primary" size="sm" icon={RefreshCw} onClick={onRetry}>
            {t('offline.retryOnline')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4" data-testid="offline-action-modal">
        <div className="rounded-xl border border-warn-500/35 bg-warn-500/10 p-3.5 text-sm text-warn-200">
          <p className="font-semibold text-white">
            {t('offline.actionSummary', { action: actionLabel })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-warn-200/90">
            {customNote ?? t('offline.nextStep')}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-ink-900/70 p-4">
          <div className="mb-2.5 text-xs font-semibold tracking-normal text-proof-300">
            {t('offline.stillWorksTitle')}
          </div>
          <ul className="space-y-2 text-xs text-slate-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-proof-400" aria-hidden="true" />
              <span>{t('offline.stillWorksLabels')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-proof-400" aria-hidden="true" />
              <span>{t('offline.stillWorksRecorder')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-proof-400" aria-hidden="true" />
              <span>{t('offline.stillWorksVault')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-proof-400" aria-hidden="true" />
              <span>{t('offline.stillWorksLicense')}</span>
            </li>
          </ul>
        </div>
      </div>
    </Modal>
  );
}
