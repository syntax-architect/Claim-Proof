import { memo } from 'react';
import { Lock } from 'lucide-react';
import { m } from 'framer-motion';
import { cn } from '../../lib/utils';
import { Card } from '../ui';

export interface PhotoSlotsPanelProps {
  photos: (string | null)[];
  canCollage: boolean;
  onUpgradeClick: () => void;
}

const SLOT_LABELS = ['T+0.5s', 'T+3s', 'T+6s', 'T+9s'];

export const PhotoSlotsPanel = memo(function PhotoSlotsPanel({
  photos,
  canCollage,
  onUpgradeClick
}: PhotoSlotsPanelProps) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="font-display text-base font-bold text-white">Photo evidence slots</div>
        {!canCollage && (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-warn-300 underline-offset-2 hover:underline"
          >
            <Lock className="h-3 w-3" aria-hidden="true" />
            ClaimRadar Pro
          </button>
        )}
      </div>
      <div className={cn('mt-3 grid grid-cols-4 gap-2', !canCollage && 'opacity-70')}>
        {photos.map((photo, i) => (
          <div
            key={i}
            className="relative aspect-square overflow-hidden rounded-lg border border-line bg-ink-950"
          >
            {photo ? (
              <m.img
                key={photo}
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 26 }}
                src={photo}
                alt={`Evidence ${i + 1}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1 text-slate-300">
                <span className="font-mono text-[11px] font-medium text-slate-200">
                  {SLOT_LABELS[i]}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 text-[11px] text-slate-500">
        {canCollage
          ? '4 frames auto-captured mid-clip and stitched into a 2×2 collage.'
          : 'Auto 4-photo collage is a ClaimRadar Pro feature.'}
      </div>
    </Card>
  );
});
