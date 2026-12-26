import { useState } from 'react';
import { Ban, Trash2, Upload } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { useI18n } from '../../lib/i18n';
import { formatISTShort } from '../../lib/dateUtils';
import {
  addCancelledAwbs,
  parseCancellationInput,
  removeCancelledAwb
} from '../../services/cancellationWatchlist';
import { Badge, Button, Modal, useToast } from '../ui';

export function CancellationWatchlistModal({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const list = useLiveQuery(() => db.cancelledAwbs.toArray(), []) ?? [];
  const [rawText, setRawText] = useState('');

  const handleSaveText = async () => {
    const entries = parseCancellationInput(rawText);
    if (entries.length === 0) {
      toast.warn(t('cancelWatch.empty'));
      return;
    }
    const count = await addCancelledAwbs(entries);
    setRawText('');
    toast.success(t('cancelWatch.added'), `${count} AWB(s)`);
  };

  const handleCsvUpload = async (file: File) => {
    const text = await file.text();
    const entries = parseCancellationInput(text);
    if (entries.length === 0) {
      toast.warn(t('cancelWatch.empty'));
      return;
    }
    const count = await addCancelledAwbs(entries);
    toast.success(t('cancelWatch.added'), `${count} AWB(s)`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('cancelWatch.title')}
      subtitle={t('cancelWatch.subtitle')}
      icon={Ban}
      width="lg"
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={t('cancelWatch.placeholder')}
            className="w-full rounded-xl border border-line bg-ink-900 p-3 font-mono text-xs text-slate-100"
            data-testid="cancel-watch-input"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="cursor-pointer rounded-lg border border-line bg-ink-850 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-proof-400/50">
              <span className="inline-flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5 text-proof-400" />
                {t('cancelWatch.uploadCsv')}
              </span>
              <input
                type="file"
                accept=".csv,text/csv,.txt"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleCsvUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleSaveText()}
              data-testid="cancel-watch-add-btn"
            >
              {t('cancelWatch.addButton')}
            </Button>
          </div>
        </div>

        <div className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t('cancelWatch.activeList')}</span>
            <Badge tone="danger">{list.length}</Badge>
          </div>
          {list.length === 0 ? (
            <p className="text-xs text-slate-500">{t('cancelWatch.none')}</p>
          ) : (
            <div className="max-h-56 space-y-1.5 overflow-y-auto">
              {list.map((entry) => (
                <div
                  key={entry.awb}
                  className="flex items-center justify-between gap-2 rounded-lg border border-danger-500/30 bg-danger-500/5 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-white">{entry.awb}</span>
                    <span className="ml-2 text-slate-400">{entry.reason}</span>
                    <span className="ml-2 font-mono text-[10px] text-slate-500">
                      {formatISTShort(entry.addedAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${entry.awb}`}
                    onClick={() => void removeCancelledAwb(entry.awb)}
                    className="text-slate-400 hover:text-danger-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
