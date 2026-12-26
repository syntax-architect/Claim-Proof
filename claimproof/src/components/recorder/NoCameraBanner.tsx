import { memo } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { Button } from '../ui';

export interface NoCameraBannerProps {
  onRetry: () => void;
}

export const NoCameraBanner = memo(function NoCameraBanner({ onRetry }: NoCameraBannerProps) {
  return (
    <div className="glass-soft flex flex-wrap items-center justify-between gap-3 border-warn-500/40 bg-warn-500/10 px-4 py-2.5 text-xs text-warn-300">
      <div className="flex items-center gap-2">
        <CameraOff className="h-4 w-4 shrink-0" />
        <span>
          <strong>DEMO CAMERA:</strong> Synthetic scene running. Every state below works exactly as
          on real hardware.
        </span>
      </div>
      <Button variant="outline" size="xs" icon={Camera} onClick={onRetry}>
        Connect Camera
      </Button>
    </div>
  );
});
