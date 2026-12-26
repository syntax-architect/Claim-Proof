import { memo } from 'react';
import { Play } from 'lucide-react';
import { formatISTShort } from '../../lib/dateUtils';
import { formatBytes } from '../../lib/utils';
import { Card } from '../ui';
import type { RecordingMeta } from '../../types';

export interface RecentRecordingsPanelProps {
  recent: RecordingMeta[] | undefined;
}

export const RecentRecordingsPanel = memo(function RecentRecordingsPanel({
  recent
}: RecentRecordingsPanelProps) {
  return (
    <Card className="p-5">
      <div className="font-display text-base font-bold text-white">Recent recordings</div>
      <div className="mt-3 space-y-2">
        {(recent?.length ?? 0) === 0 ? (
          <div className="text-sm text-slate-500">Nothing recorded yet.</div>
        ) : (
          recent?.map((r) => (
            <div key={r.id} className="glass-soft flex items-center gap-2.5 p-2.5">
              <Play className="h-3.5 w-3.5 shrink-0 text-info-400" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-xs font-semibold text-white">{r.awb}</div>
                <div className="truncate text-[10px] text-slate-500">
                  {r.type === 'return' ? 'Return' : 'Dispatch'} · {r.durationSec}s ·{' '}
                  {formatBytes(r.videoBytes + r.photoBytes)}
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-600">
                {formatISTShort(r.startedAt)}
              </span>
            </div>
          ))
        )}
      </div>
    </Card>
  );
});
