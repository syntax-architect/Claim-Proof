import { memo, useEffect, useState } from 'react';
import { RECORDER_CONFIG } from '../../config/recorderConfig';
import { cn } from '../../lib/utils';

export interface RecordingTimerHudProps {
  /** Timestamp (ms epoch) when the current recording started, or null when idle. */
  startedAt: number | null;
  /** Active parcel AWB shown alongside the timer. */
  awb?: string;
  /** Active parcel marketplace label (e.g. Amazon, Meesho). */
  marketplace?: string;
  /** Target file size limit in MB for warning colorization. */
  targetSizeMB: number;
  /** Whether the marketplace upload limit is officially verified. */
  targetSizeVerified?: boolean;
  /** Optional ref updated with the latest elapsed seconds for non-rendering callers. */
  elapsedRef?: React.MutableRefObject<number>;
}

/**
 * Isolated REC timer and estimated file-size HUD ticker.
 * Manages its own 1s interval so timer ticks never re-render the rest of
 * VideoRecorderStation (capture details form, photo slots, recent recordings, toolbar).
 */
export const RecordingTimerHud = memo(function RecordingTimerHud({
  startedAt,
  awb,
  marketplace,
  targetSizeMB,
  targetSizeVerified = false,
  elapsedRef
}: RecordingTimerHudProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) {
      setElapsed(0);
      if (elapsedRef) elapsedRef.current = 0;
      return;
    }

    const update = () => {
      const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      setElapsed(sec);
      if (elapsedRef) elapsedRef.current = sec;
    };

    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [startedAt, elapsedRef]);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const estimatedBytes = elapsed * RECORDER_CONFIG.bytesPerSecond;
  const estimatedMBNum = estimatedBytes / (1024 * 1024);
  const estimatedMB = estimatedMBNum.toFixed(1);
  const isApproachingTarget = estimatedMBNum >= targetSizeMB * 0.85 && estimatedMBNum <= targetSizeMB;
  const isOverTarget = estimatedMBNum > targetSizeMB;
  const mpLabel = marketplace && marketplace !== 'Unknown' ? marketplace : null;
  const limitMetaParts = [
    mpLabel,
    !targetSizeVerified ? 'unverified' : null
  ].filter(Boolean);
  const limitMetaSuffix = limitMetaParts.length > 0 ? ` (${limitMetaParts.join(' · ')})` : '';

  return (
    <div
      className={cn(
        'flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 sm:gap-3 sm:px-4',
        isOverTarget || isApproachingTarget
          ? 'border-warn-500/50 bg-warn-500/10'
          : 'border-danger-500/40 bg-danger-500/5'
      )}
    >
      <span className="flex items-center gap-1.5 font-mono text-sm font-bold text-danger-400">
        <span className="h-2.5 w-2.5 animate-rec-pulse rounded-full bg-danger-500" />
        REC {mm}:{ss}
      </span>
      <span className="truncate font-mono text-sm font-semibold text-white">{awb}</span>
      <span
        className={cn(
          'font-mono text-xs',
          isOverTarget || isApproachingTarget ? 'font-semibold text-warn-400' : 'text-slate-400'
        )}
      >
        ~{estimatedMB} MB / Target: &lt;{targetSizeMB} MB{limitMetaSuffix}
        {isOverTarget
          ? ' · Over limit (original kept safe)'
          : isApproachingTarget
            ? ' · Approaching limit'
            : ''}
      </span>
    </div>
  );
});

const HUD_STEPS = [
  { title: 'Show AWB Label', doneAfter: 5 },
  { title: 'Show Product Condition', doneAfter: 15 },
  { title: 'Seal Polybag on Camera', doneAfter: Number.POSITIVE_INFINITY }
];

/**
 * Isolated step progress HUD overlay during dispatch recording.
 * Ticks independently on its own interval so VideoRecorderStation stays static.
 */
export const RecordingStepsHud = memo(function RecordingStepsHud({
  startedAt
}: {
  startedAt: number | null;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) {
      setElapsed(0);
      return;
    }
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const activeStep = elapsed < 5 ? 0 : elapsed < 15 ? 1 : 2;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4">
      <div className="pointer-events-auto mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-line bg-ink-950/90 px-4 py-3 backdrop-blur">
        {HUD_STEPS.map((step, i) => (
          <div key={step.title} className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-bold',
                i < activeStep
                  ? 'border-success-400/60 bg-success-500/20 text-success-300'
                  : i === activeStep
                    ? 'animate-rec-pulse border-warn-400/70 bg-warn-500/20 text-warn-300'
                    : 'border-line bg-ink-850 text-slate-400'
              )}
            >
              {i < activeStep ? '✓' : i + 1}
            </span>
            <span
              className={cn(
                'hidden truncate text-xs font-medium sm:block',
                i === activeStep ? 'text-slate-50' : 'text-slate-400'
              )}
            >
              {step.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});
