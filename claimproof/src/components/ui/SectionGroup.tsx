import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Badge } from './index';

export interface SectionGroupProps {
  id?: string;
  icon: LucideIcon;
  iconTone?: 'proof' | 'success' | 'info' | 'warn' | 'danger';
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'proof' | 'danger' | 'warn' | 'info' | 'neutral' | 'mono' | 'outline';
  defaultOpen?: boolean;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

const ICON_TONE_CLASSES: Record<NonNullable<SectionGroupProps['iconTone']>, string> = {
  proof: 'border-proof-500/30 bg-proof-500/12 text-proof-300',
  success: 'border-success-500/30 bg-success-500/12 text-success-300',
  info: 'border-info-500/30 bg-info-500/12 text-info-300',
  warn: 'border-warn-500/30 bg-warn-500/12 text-warn-300',
  danger: 'border-danger-500/30 bg-danger-500/12 text-danger-300'
};

/**
 * Calm, collapsible section wrapper that reduces visual clutter on dense pages
 * while keeping every feature one click away and preserving DOM visibility by default.
 */
export function SectionGroup({
  id,
  icon: Icon,
  iconTone = 'proof',
  title,
  subtitle,
  badge,
  badgeTone = 'neutral',
  defaultOpen = true,
  actions,
  children,
  className
}: SectionGroupProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      id={id}
      className={cn(
        'scroll-mt-28 rounded-2xl border border-line/80 bg-ink-900/35 p-4 transition-colors sm:p-5',
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="group flex min-h-[44px] w-full min-w-0 flex-1 items-start gap-3 rounded-lg py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/50 sm:items-center"
        >
          <span
            className={cn(
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors sm:mt-0',
              ICON_TONE_CLASSES[iconTone]
            )}
          >
            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-display text-base font-bold leading-snug text-white">
                {title}
              </span>
              {badge && <Badge tone={badgeTone}>{badge}</Badge>}
            </span>
            {subtitle && (
              <span className="mt-0.5 block text-xs leading-snug text-slate-400">{subtitle}</span>
            )}
          </span>
          <ChevronDown
            className={cn(
              'mt-2 h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-hover:text-slate-300 sm:mt-0',
              open ? 'rotate-0' : '-rotate-90'
            )}
            aria-hidden="true"
          />
        </button>
        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 pl-12 sm:pl-0">
            {actions}
          </div>
        )}
      </div>

      {open && <div className="mt-4 space-y-4">{children}</div>}
    </section>
  );
}
