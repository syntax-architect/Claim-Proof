/* Real browser storage health & persistent storage lock card.
 * Protects seller evidence metadata from silent browser cache eviction (Rule 11).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { HardDrive, Lock, RefreshCw, ShieldCheck, ShieldAlert, WifiOff } from 'lucide-react';
import { isFeatureEnabled } from '../../config/featureFlags';
import { useI18n } from '../../lib/i18n';
import { formatBytes } from '../../lib/utils';
import {
  getStorageHealth,
  requestPersistentStorage,
  type StorageHealthSnapshot
} from '../../services/storageHealth';
import { Badge, Button, Card, useToast } from '../ui';

export function StorageProtectionCard({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const [health, setHealth] = useState<StorageHealthSnapshot | null>(null);
  const [requesting, setRequesting] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const snap = await getStorageHealth();
    if (mountedRef.current) setHealth(snap);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!isFeatureEnabled('storageProtection')) return null;

  const handleProtect = async () => {
    setRequesting(true);
    try {
      const outcome = await requestPersistentStorage();
      await refresh();
      if (!mountedRef.current) return;
      if (outcome === 'granted') {
        toast.success(t('storage.protected'), t('storage.protectGrantedToast'));
      } else if (outcome === 'unsupported') {
        toast.info(t('storage.unsupported'), t('storage.protectUnsupportedToast'));
      } else {
        toast.warn(t('storage.notProtected'), t('storage.protectDeniedToast'));
      }
    } finally {
      if (mountedRef.current) setRequesting(false);
    }
  };

  const pct = health?.usedPercent ?? null;
  const barTone =
    pct !== null && pct >= 85 ? 'bg-danger-500' : pct !== null && pct >= 65 ? 'bg-warn-500' : 'bg-proof-500';

  return (
    <div data-testid="storage-protection-card">
      <Card className={compact ? 'p-4' : 'p-5'}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-proof-500/25 bg-proof-500/12 text-proof-300">
              <HardDrive className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-white">
                  {t('storage.healthTitle')}
                </span>
                {health?.persisted === true ? (
                  <span data-testid="storage-status-badge">
                    <Badge tone="proof">
                      <ShieldCheck className="h-3 w-3" />
                      {t('storage.protected')}
                    </Badge>
                  </span>
                ) : health?.persisted === false ? (
                  <span data-testid="storage-status-badge">
                    <Badge tone="warn">
                      <ShieldAlert className="h-3 w-3" />
                      {t('storage.notProtected')}
                    </Badge>
                  </span>
                ) : health ? (
                  <span data-testid="storage-status-badge">
                    <Badge tone="neutral">{t('storage.unsupported')}</Badge>
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">{t('storage.healthSub')}</div>
            </div>
          </div>

        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          <Button
            variant="ghost"
            size="xs"
            icon={RefreshCw}
            className="h-9 w-9 sm:h-7 sm:w-auto"
            onClick={() => void refresh()}
            aria-label={t('storage.refreshButton')}
          />
          {health?.persisted === false && (
            <Button
              variant="primary"
              size="xs"
              icon={Lock}
              loading={requesting}
              className="h-9 flex-1 sm:h-7 sm:flex-initial"
              onClick={() => void handleProtect()}
              data-testid="storage-protect-button"
            >
              {t('storage.protectButton')}
            </Button>
          )}
        </div>
      </div>

      {/* Quota bar & offline readiness */}
      <div className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <span className="break-words font-mono mono-tabular">
            {health && health.usageBytes !== null && health.quotaBytes !== null
              ? t('storage.usageCompact', {
                  used: formatBytes(health.usageBytes),
                  quota: formatBytes(health.quotaBytes)
                })
              : t('storage.usageUnknown')}
          </span>
          <span className="flex items-center gap-1.5">
            {health?.offlineReady ? (
              <>
                <ShieldCheck className="h-3 w-3 text-proof-400" />
                {t('storage.offlineReady')}
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3 text-slate-500" />
                {t('storage.offlinePending')}
              </>
            )}
          </span>
        </div>

        {pct !== null && (
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-ink-800"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('storage.healthTitle')}
          >
            <div
              className={`h-full rounded-full transition-colors duration-300 ${barTone}`}
              style={{ width: `${Math.max(2, pct)}%` }}
            />
          </div>
        )}
      </div>
    </Card>
    </div>
  );
}
