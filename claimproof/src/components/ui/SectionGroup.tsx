import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Badge } from './index';

export interface SectionGroupProps {
  id?: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'proof' | 'danger' | 'warn' | 'info' | 'neutral' | 'mono' | 'outline';
  defaultOpen?: boolean;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Calm, collapsible section wrapper that reduces visual clutter on dense pages
 * while keeping every feature one click away and preserving DOM visibility by default.
 */
export function SectionGroup({
  id,
  icon: Icon,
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
        'scroll-mt-24 rounded-2xl border border-line/80 bg-ink-900/35 p-4 transition-colors sm:p-5',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="group flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/50 rounded-lg"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-ink-850/90 text-proof-300 transition-colors group-hover:border-proof-500/40">
            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-display text-base font-bold text-white">{title}</span>
              {badge && <Badge tone={badgeTone}>{badge}</Badge>}
            </span>
            {subtitle && (
              <span className="mt-0.5 block truncate text-xs text-slate-400">{subtitle}</span>
            )}
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-hover:text-slate-300',
              open ? 'rotate-0' : '-rotate-90'
            )}
            aria-hidden="true"
          />
        </button>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>

      {open && <div className="mt-4 space-y-4">{children}</div>}
    </section>
  );
}
