import { Check, ClipboardCopy } from 'lucide-react';
import { useState } from 'react';
import { formatIST } from '../../lib/dateUtils';
import { useI18n } from '../../lib/i18n';
import type { ClaimItem, RecordingMeta } from '../../types';

export function PortalCopyStepper({
  claim,
  dispatchRec,
  returnRec,
  fullText
}: {
  claim: ClaimItem;
  dispatchRec?: RecordingMeta | null;
  returnRec?: RecordingMeta | null;
  fullText: string;
}) {
  const { t } = useI18n();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const steps = [
    { id: 'order', label: 'Order ID', value: claim.orderId },
    { id: 'awb', label: 'AWB', value: claim.awb },
    { id: 'sku', label: 'SKU', value: claim.sku },
    { id: 'qty', label: 'Qty', value: String(claim.qty) },
    { id: 'reason', label: 'Reason', value: claim.flagReason },
    {
      id: 'dispatch',
      label: 'Dispatch IST',
      value: dispatchRec ? formatIST(dispatchRec.startedAt) : ''
    },
    {
      id: 'return',
      label: 'Return IST',
      value: returnRec ? formatIST(returnRec.startedAt) : formatIST(claim.returnScanAt)
    },
    { id: 'seal', label: 'Seal ID', value: dispatchRec?.sealId || '' },
    { id: 'sha', label: 'SHA-256', value: dispatchRec?.sha256 || '' },
    { id: 'letter', label: 'Full Letter', value: fullText }
  ].filter((s) => s.value.trim().length > 0);

  const copyField = (id: string, value: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
    });
  };

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-ink-900/50 p-2.5"
      data-testid="portal-copy-stepper"
    >
      <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {t('portalStepper.label')}:
      </span>
      {steps.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => copyField(s.id, s.value)}
          className="inline-flex items-center gap-1 rounded-md border border-line bg-ink-850 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-proof-400/60"
        >
          {copiedId === s.id ? (
            <Check className="h-3 w-3 text-success-400" />
          ) : (
            <ClipboardCopy className="h-3 w-3 text-proof-400" />
          )}
          <span>{s.label}</span>
        </button>
      ))}
    </div>
  );
}
