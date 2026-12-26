import { useEffect, useState } from 'react';
import { AlertTriangle, HardDrive, RotateCcw } from 'lucide-react';
import { DB_RECOVERY_EVENT, type DbRecoveryKind } from '../../lib/dbRecovery';
import { useI18n } from '../../lib/i18n';
import { Button, Modal } from './index';

/**
 * Plain-language recovery dialog for IndexedDB QuotaExceededError and corrupt
 * browser database states (Rule 12). NEVER deletes user Vault video files (Rule 11).
 */
export function DbRecoveryDialog() {
  const { t } = useI18n();
  const [kind, setKind] = useState<DbRecoveryKind | null>(null);

  useEffect(() => {
    const onRecovery = (ev: Event) => {
      const detail = (ev as CustomEvent<DbRecoveryKind>).detail;
      if (detail === 'quota_exceeded' || detail === 'corrupt_db') {
        setKind(detail);
      }
    };
    window.addEventListener(DB_RECOVERY_EVENT, onRecovery);
    return () => window.removeEventListener(DB_RECOVERY_EVENT, onRecovery);
  }, []);

  if (!kind) return null;

  const isQuota = kind === 'quota_exceeded';

  return (
    <Modal
      open={Boolean(kind)}
      onClose={() => setKind(null)}
      icon={isQuota ? HardDrive : AlertTriangle}
      title={isQuota ? t('dbRecovery.quotaTitle') : t('dbRecovery.corruptTitle')}
      subtitle={t('dbRecovery.videosSafeSubtitle')}
      width="md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setKind(null)}>
            {t('common.close')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={RotateCcw}
            onClick={() => window.location.reload()}
          >
            {t('dbRecovery.reloadButton')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-sm leading-relaxed text-slate-300">
        <p>{isQuota ? t('dbRecovery.quotaBody') : t('dbRecovery.corruptBody')}</p>
        <div className="rounded-xl border border-warn-500/30 bg-warn-500/10 p-3 text-xs text-warn-200">
          <div className="font-semibold">{t('dbRecovery.nextStepsHeading')}</div>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li>
              {isQuota ? t('dbRecovery.quotaStep1') : t('dbRecovery.corruptStep1')}
            </li>
            <li>
              {isQuota ? t('dbRecovery.quotaStep2') : t('dbRecovery.corruptStep2')}
            </li>
            <li>{t('dbRecovery.vaultSafeNote')}</li>
          </ul>
        </div>
      </div>
    </Modal>
  );
}
