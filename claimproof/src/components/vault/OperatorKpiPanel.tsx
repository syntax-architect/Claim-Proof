import { useMemo, useState } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { useI18n } from '../../lib/i18n';
import { computeOperatorKpis, createOperatorProfile } from '../../services/operatorService';
import { Badge, Button, Card, useToast } from '../ui';

export function OperatorKpiPanel() {
  const { t } = useI18n();
  const toast = useToast();

  const rawOperators = useLiveQuery(() => db.operators.toArray(), [], []);
  const rawRecordings = useLiveQuery(() => db.recordings.toArray(), [], []);
  const rawClaims = useLiveQuery(() => db.claims.toArray(), [], []);

  const operators = useMemo(
    () => (Array.isArray(rawOperators) ? rawOperators : []),
    [rawOperators]
  );
  const recordings = useMemo(
    () => (Array.isArray(rawRecordings) ? rawRecordings : []),
    [rawRecordings]
  );
  const claims = useMemo(() => (Array.isArray(rawClaims) ? rawClaims : []), [rawClaims]);

  const [name, setName] = useState('');
  const [role, setRole] = useState<'operator' | 'supervisor'>('operator');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  const kpis = useMemo(() => {
    const result = computeOperatorKpis(recordings, claims);
    return Array.isArray(result) ? result : [];
  }, [recordings, claims]);

  const handleAdd = async () => {
    setBusy(true);
    try {
      await createOperatorProfile({ name, role, pin });
      setName('');
      setPin('');
      toast.success(t('operators.status.added'));
    } catch (err) {
      toast.error(
        t('operators.error.invalid'),
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4 p-5" data-testid="operator-kpi-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-proof-400" />
          <h3 className="text-sm font-semibold text-white">{t('operators.title')}</h3>
        </div>
        <Badge tone="mono">{operators.length} {t('operators.profilesCount')}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <input
          type="text"
          name="operator_display_label"
          autoComplete="off"
          data-lpignore="true"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('operators.namePlaceholder')}
          className="rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as 'operator' | 'supervisor')}
          className="rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
        >
          <option value="operator">{t('operators.roleOperator')}</option>
          <option value="supervisor">{t('operators.roleSupervisor')}</option>
        </select>
        <input
          type="password"
          name="operator_pin_code"
          autoComplete="new-password"
          data-lpignore="true"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder={t('operators.pinPlaceholder')}
          className="rounded-lg border border-line bg-ink-900 px-3 py-2 text-xs text-slate-100"
        />
        <Button
          variant="secondary"
          size="sm"
          icon={UserPlus}
          disabled={busy}
          onClick={() => void handleAdd()}
          data-testid="operator-add-btn"
        >
          {t('operators.addButton')}
        </Button>
      </div>

      {kpis.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-slate-500">
                <th className="py-2">{t('operators.col.name')}</th>
                <th className="py-2 text-right">{t('operators.col.parcels')}</th>
                <th className="py-2 text-right">{t('operators.col.avgSec')}</th>
                <th className="py-2 text-right">{t('operators.col.flagged')}</th>
                <th className="py-2 text-right">{t('operators.col.claimRate')}</th>
                <th className="py-2 text-right">{t('operators.col.reviewPending')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60 text-slate-200">
              {kpis.map((row) => (
                <tr key={row.operatorKey}>
                  <td className="py-2 font-medium">{row.operatorName}</td>
                  <td className="py-2 text-right font-mono">{row.totalParcels}</td>
                  <td className="py-2 text-right font-mono">{row.avgDurationSec}s</td>
                  <td className="py-2 text-right font-mono">{row.flaggedCount}</td>
                  <td className="py-2 text-right font-mono">{row.claimRatePct}%</td>
                  <td className="py-2 text-right font-mono">{row.supervisorPending}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
