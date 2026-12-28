/* SABOOT UI kit — dark control-room primitives.
 * Every module builds on these; do not hand-roll variants elsewhere. */

import { BRAND } from '../../config/brand';
import { AnimatePresence, m } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  X,
  XCircle,
  type LucideIcon
} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode
} from 'react';
import { cn } from '../../lib/utils';

/* ── Card ────────────────────────────────────────────────────────────── */

export function Card({
  className,
  children,
  hover = false,
  glow = false,
  ...rest
}: {
  className?: string;
  children: ReactNode;
  hover?: boolean;
  glow?: boolean;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'glass',
        hover &&
          'transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-proof-400/35 hover:shadow-[0_8px_24px_-10px_rgba(201,164,92,0.14)]',
        glow &&
          'border-proof-500/35 shadow-[0_10px_36px_-16px_color-mix(in_srgb,var(--cp-accentsolid)_45%,transparent)]',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ── Stagger (framer-motion list reveal helpers) ───────────────────── */

export function Stagger({
  children,
  className,
  gap = 0.04,
  delay = 0
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
  delay?: number;
}) {
  return (
    <m.div
      className={className}
      initial="off"
      animate="on"
      variants={{
        off: {},
        on: { transition: { staggerChildren: gap, delayChildren: delay } }
      }}
    >
      {children}
    </m.div>
  );
}

export function StaggerItem({
  children,
  className,
  y = 8,
  index
}: {
  children: ReactNode;
  className?: string;
  y?: number;
  index?: number;
}) {
  const itemDelay = index !== undefined && index > 8 ? 8 * 0.04 : undefined;
  return (
    <m.div
      className={className}
      variants={{
        off: { opacity: 0, y },
        on: {
          opacity: 1,
          y: 0,
          transition: {
            duration: 0.2,
            ease: [0.16, 1, 0.3, 1],
            delay: itemDelay
          }
        }
      }}
    >
      {children}
    </m.div>
  );
}

/* ── Button ──────────────────────────────────────────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'relative overflow-hidden bg-proof-500 text-on-accent font-semibold hover:bg-proof-600 active:bg-proof-700 shadow-sm hover:shadow-md active:scale-[0.98]',
  secondary:
    'bg-ink-700/70 text-slate-100 border border-line hover:bg-ink-600 hover:border-line-bright active:scale-[0.98]',
  ghost: 'text-slate-400 hover:text-slate-200 hover:bg-ink-800/70',
  outline:
    'border border-proof-500/45 text-proof-300 hover:bg-proof-500/10 hover:border-proof-500/70 active:scale-[0.98]',
  danger:
    'bg-danger-600 text-pure-white font-semibold hover:bg-danger-700 border border-danger-500/50 active:scale-[0.98]'
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs rounded-lg gap-1.5',
  sm: 'h-8 px-3 text-[13px] rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-6 text-[15px] rounded-xl gap-2.5',
  xl: 'h-14 px-8 text-base rounded-2xl gap-3'
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  className,
  children,
  disabled,
  onMouseEnter,
  ...rest
}: ButtonProps) {
  const [hasHovered, setHasHovered] = useState(false);

  return (
    <button
      className={cn(
        'inline-flex select-none items-center justify-center font-medium transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/60',
        'disabled:pointer-events-none disabled:opacity-45',
        BUTTON_SIZES[size],
        BUTTON_VARIANTS[variant],
        className
      )}
      disabled={disabled || loading}
      onMouseEnter={(e) => {
        if (variant === 'primary' && !hasHovered) {
          setHasHovered(true);
        }
        onMouseEnter?.(e);
      }}
      {...rest}
    >
      {variant === 'primary' && hasHovered && (
        <m.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent"
          initial={{ x: '-100%' }}
          animate={{ x: '200%' }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
      ) : (
        Icon && (
          <Icon
            className={size === 'xs' || size === 'sm' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
          />
        )
      )}
      {children}
      {IconRight && (
        <IconRight
          className={size === 'xs' || size === 'sm' ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'}
        />
      )}
    </button>
  );
}

/* ── Badge / Kbd / StatusDot ─────────────────────────────────────────── */

export type BadgeTone =
  | 'neutral'
  | 'proof'
  | 'success'
  | 'warn'
  | 'danger'
  | 'info'
  | 'outline'
  | 'mono';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink-700/80 text-slate-300 border border-line',
  proof: 'bg-proof-500/15 text-proof-300 border border-proof-500/30',
  success:
    'bg-success-500/10 text-slate-100 border border-success-500/40 dark:bg-success-500/15 dark:text-success-300 dark:border-success-500/30',
  warn: 'bg-warn-500/15 text-warn-300 border border-warn-500/30',
  danger: 'bg-danger-500/15 text-danger-300 border border-danger-500/30',
  info: 'bg-info-500/15 text-info-300 border border-info-500/30',
  outline: 'bg-transparent text-slate-400 border border-line-bright',
  mono: 'bg-ink-800 text-slate-200 border border-line font-mono'
};

export function Badge({
  tone = 'neutral',
  className,
  title,
  children,
  ...rest
}: {
  tone?: BadgeTone;
  className?: string;
  title?: string;
  children: ReactNode;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-wide',
        BADGE_TONES[tone],
        className
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line-bright bg-ink-800/80 px-1.5 font-mono text-[11px] font-semibold text-slate-400 shadow-[0_1px_0_rgba(0,0,0,0.25)]',
        className
      )}
    >
      {children}
    </kbd>
  );
}

export function StatusDot({
  tone = 'proof',
  pulse = false,
  className
}: {
  tone?: 'proof' | 'success' | 'warn' | 'danger' | 'info' | 'neutral';
  pulse?: boolean;
  className?: string;
}) {
  const color =
    tone === 'proof'
      ? 'bg-proof-400'
      : tone === 'success'
        ? 'bg-success-400'
        : tone === 'warn'
          ? 'bg-warn-400'
          : tone === 'danger'
            ? 'bg-danger-400'
            : tone === 'info'
              ? 'bg-info-400'
              : 'bg-slate-500';
  return (
    <span className={cn('relative inline-flex h-2 w-2 shrink-0', className)}>
      <span className={cn('absolute inset-0 rounded-full', color)} />
      {pulse && <span className={cn('absolute inset-0 animate-ping-slow rounded-full', color)} />}
    </span>
  );
}

/* ── CountUp / StatCard ──────────────────────────────────────────────── */

const inNumberFormatter = new Intl.NumberFormat('en-IN');

export function CountUp({ value, duration = 600 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - start) / duration));
      const eased = 1 - Math.pow(1 - p, 3);
      const rounded = Math.round(from + (value - from) * eased);
      setDisplay(Object.is(rounded, -0) ? 0 : rounded);
      if (p < 1) raf = requestAnimationFrame(step);
      else prev.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{inNumberFormatter.format(display)}</>;
}

const STAT_TONES = {
  proof: {
    chip: 'bg-proof-500/12 text-proof-300 border-proof-500/25',
    bar: 'from-proof-600 to-proof-400'
  },
  warn: {
    chip: 'bg-warn-500/12 text-warn-300 border-warn-500/25',
    bar: 'from-warn-600 to-warn-400'
  },
  danger: {
    chip: 'bg-danger-500/12 text-danger-300 border-danger-500/25',
    bar: 'from-danger-600 to-danger-400'
  },
  info: {
    chip: 'bg-info-500/12 text-info-300 border-info-500/25',
    bar: 'from-info-500 to-info-300'
  }
} as const;

export function StatCard({
  icon: Icon,
  label,
  value,
  suffix,
  sub,
  tone = 'proof',
  progress,
  className
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  suffix?: string;
  sub?: ReactNode;
  tone?: keyof typeof STAT_TONES;
  progress?: { value: number; max: number };
  className?: string;
}) {
  const t = STAT_TONES[tone];
  const pct =
    progress && progress.max > 0
      ? Math.min(100, Math.round((progress.value / progress.max) * 100))
      : null;
  return (
    <Card hover className={cn('group relative overflow-hidden p-4 sm:p-5', className)}>
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100',
          tone === 'danger'
            ? 'bg-danger-500/15'
            : tone === 'warn'
              ? 'bg-warn-500/15'
              : tone === 'info'
                ? 'bg-info-500/15'
                : 'bg-proof-500/15'
        )}
      />
      <div className="relative flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 sm:text-[11px] sm:tracking-[0.14em]">
            {label}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white mono-tabular sm:mt-2 sm:text-3xl">
            {typeof value === 'number' ? <CountUp value={value} /> : value}
            {suffix && <span className="ml-1 text-lg font-semibold text-slate-400">{suffix}</span>}
          </div>
          {sub && <div className="mt-1.5 text-xs text-slate-400">{sub}</div>}
        </div>
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 sm:h-10 sm:w-10',
            t.chip
          )}
        >
          <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
      </div>
      {pct !== null && (
        <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-ink-700">
          <div
            className={cn(
              'h-full rounded-full bg-gradient-to-r transition-colors duration-700',
              t.bar
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </Card>
  );
}

/* ── Ring (circular progress) ────────────────────────────────────────── */

const RING_COLORS: Record<string, string> = {
  proof: 'var(--cp-accent-solid)',
  warn: '#E39A4F',
  danger: '#D9534A',
  info: '#7F96AD',
  neutral: 'var(--cp-surface-3)'
};

export function Ring({
  progress,
  size = 52,
  stroke = 5,
  tone = 'proof',
  className,
  children
}: {
  progress: number;
  size?: number;
  stroke?: number;
  tone?: keyof typeof RING_COLORS;
  className?: string;
  children?: ReactNode;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--cp-surface-3)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={RING_COLORS[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.16,1,0.3,1)' }}
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      )}
    </div>
  );
}

/* ── ProgressBar ─────────────────────────────────────────────────── */

export function ProgressBar({
  value,
  max,
  tone = 'proof',
  className
}: {
  value: number;
  max: number;
  tone?: 'proof' | 'warn' | 'danger' | 'info';
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const bar =
    tone === 'warn'
      ? 'from-warn-600 to-warn-400'
      : tone === 'danger'
        ? 'from-danger-600 to-danger-400'
        : tone === 'info'
          ? 'from-info-500 to-info-300'
          : 'from-proof-600 to-proof-400';
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-ink-700', className)}>
      <div
        className={cn('h-full rounded-full bg-gradient-to-r transition-colors duration-500', bar)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/* ── Toggle / Segmented / Field ──────────────────────────────────────── */

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled = false
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: ReactNode;
  hint?: string;
  disabled?: boolean;
}) {
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full border transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500/60',
        checked ? 'border-proof-400/60 bg-proof-500' : 'border-line-bright bg-ink-600',
        disabled && 'pointer-events-none opacity-40'
      )}
    >
      <span
        className={cn(
          'absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-[#ffffff] shadow-sm ring-1 ring-black/10 transition-transform duration-200',
          checked ? 'translate-x-4' : 'translate-x-0'
        )}
      />
    </button>
  );
  if (!label && !hint) return control;
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center justify-between gap-4',
        disabled && 'opacity-50'
      )}
    >
      <span className="min-w-0">
        {label && <span className="block text-sm text-slate-200">{label}</span>}
        {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
      </span>
      {control}
    </label>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'glass-soft no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto p-1',
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors duration-150',
              active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            )}
          >
            {active && (
              <m.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 rounded-lg border border-line-bright bg-ink-600 shadow-sm"
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Field({
  label,
  hint,
  children
}: {
  label: ReactNode;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
        {label}
      </div>
      {children}
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

/* ── Modal ───────────────────────────────────────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  width = 'lg',
  children,
  footer
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  width?: 'md' | 'lg' | 'xl' | 'full';
  children: ReactNode;
  footer?: ReactNode;
}) {
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
    } else if (triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const maxW =
    width === 'md'
      ? 'max-w-md'
      : width === 'lg'
        ? 'max-w-2xl'
        : width === 'xl'
          ? 'max-w-5xl'
          : 'max-w-[92rem]';

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          <button
            type="button"
            aria-label="Close dialog"
            tabIndex={-1}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />
          <m.div
            className={cn(
              'glass relative flex max-h-[88vh] w-full flex-col border-line-bright bg-ink-900/95 shadow-2xl',
              maxW
            )}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Dialog'}
          >
            {(title || Icon) && (
              <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  {Icon && (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-proof-500/25 bg-proof-500/12 text-proof-300">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div
                      role="heading"
                      aria-level={2}
                      className="font-display text-lg font-bold text-white"
                    >
                      {title}
                    </div>
                    {subtitle && <div className="mt-0.5 text-xs text-slate-400">{subtitle}</div>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-ink-700 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="border-t border-line px-6 py-4">{footer}</div>}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

/* ── EmptyState ──────────────────────────────────────────────────────── */

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  hint?: ReactNode; // backwards compatibility alias for description
  headingLevel?: 'h2' | 'h3' | 'h4';
  primaryAction?:
    | ReactNode
    | {
        label: string;
        onClick?: () => void;
        icon?: LucideIcon;
        variant?: ButtonVariant;
        className?: string;
      };
  action?: ReactNode; // backwards compatibility alias for primaryAction
  secondaryLink?:
    | ReactNode
    | {
        label: string;
        onClick?: () => void;
        href?: string;
        icon?: LucideIcon;
      };
  children?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  hint,
  headingLevel = 'h2',
  primaryAction,
  action,
  secondaryLink,
  children,
  className
}: EmptyStateProps) {
  const body = description ?? hint;
  const primary = primaryAction ?? action;
  const HeadingTag = headingLevel;

  return (
    <div
      role="region"
      aria-label={title}
      className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-line-bright bg-ink-850 text-slate-400">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <HeadingTag className="mt-4 font-display text-base font-semibold text-white">
        {title}
      </HeadingTag>
      {body && <div className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">{body}</div>}
      {children && <div className="mt-4 w-full max-w-lg">{children}</div>}
      {(primary || secondaryLink) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {primary &&
            (typeof primary === 'object' && 'label' in primary ? (
              <Button
                variant={primary.variant ?? 'primary'}
                onClick={primary.onClick}
                icon={primary.icon}
                className={primary.className}
              >
                {primary.label}
              </Button>
            ) : (
              primary
            ))}
          {secondaryLink &&
            (typeof secondaryLink === 'object' && 'label' in secondaryLink ? (
              secondaryLink.href ? (
                <a
                  href={secondaryLink.href}
                  className="inline-flex items-center gap-1.5 rounded text-xs font-semibold text-slate-400 underline underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500"
                >
                  {secondaryLink.icon && <secondaryLink.icon className="h-3.5 w-3.5" />}
                  {secondaryLink.label}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={secondaryLink.onClick}
                  className="inline-flex items-center gap-1.5 rounded text-xs font-semibold text-slate-400 underline underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-proof-500"
                >
                  {secondaryLink.icon && <secondaryLink.icon className="h-3.5 w-3.5" />}
                  {secondaryLink.label}
                </button>
              )
            ) : (
              secondaryLink
            ))}
        </div>
      )}
    </div>
  );
}

/* ── LoadingSkeleton ─────────────────────────────────────────────────── */

export interface LoadingSkeletonProps {
  className?: string;
  lines?: number;
  variant?: 'rect' | 'text' | 'card' | 'table' | 'circle';
  ariaLabel?: string;
}

export function LoadingSkeleton({
  className,
  lines = 1,
  variant = 'rect',
  ariaLabel = 'Loading content...'
}: LoadingSkeletonProps) {
  if (variant === 'circle') {
    return (
      <div
        role="status"
        aria-label={ariaLabel}
        className={cn(
          'h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ink-700/60 skeleton-shimmer',
          className
        )}
      >
        <span className="sr-only">{ariaLabel}</span>
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        role="status"
        aria-label={ariaLabel}
        className={cn(
          'glass space-y-4 p-5 border-line overflow-hidden skeleton-shimmer',
          className
        )}
      >
        <div className="flex items-center justify-between">
          <div className="h-4 w-1/3 rounded bg-ink-700/70" />
          <div className="h-7 w-7 rounded-lg bg-ink-700/60" />
        </div>
        <div className="h-8 w-1/2 rounded bg-ink-700/80" />
        <div className="h-3 w-3/4 rounded bg-ink-700/50" />
        <span className="sr-only">{ariaLabel}</span>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-label={ariaLabel}
        className={cn('w-full space-y-3 p-4 overflow-hidden skeleton-shimmer', className)}
      >
        <div className="h-8 w-full rounded bg-ink-700/60" />
        {Array.from({ length: Math.max(2, lines) }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-5 flex-1 rounded bg-ink-700/40" />
            <div className="h-5 w-20 rounded bg-ink-700/30" />
            <div className="h-5 w-16 rounded bg-ink-700/30" />
          </div>
        ))}
        <span className="sr-only">{ariaLabel}</span>
      </div>
    );
  }

  if (lines > 1) {
    return (
      <div
        role="status"
        aria-label={ariaLabel}
        className={cn('space-y-2 overflow-hidden skeleton-shimmer', className)}
      >
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className={cn(
              'rounded bg-ink-700/60',
              i === lines - 1 ? 'h-3.5 w-4/5' : 'h-3.5 w-full'
            )}
          />
        ))}
        <span className="sr-only">{ariaLabel}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label={ariaLabel}
      className={cn(
        'rounded-lg bg-ink-700/60 overflow-hidden skeleton-shimmer',
        className || 'h-6 w-full'
      )}
    >
      <span className="sr-only">{ariaLabel}</span>
    </div>
  );
}

/* ── ErrorState ──────────────────────────────────────────────────────── */

export interface ErrorStateProps {
  title?: string;
  message: ReactNode;
  icon?: LucideIcon;
  onRetry?: () => void;
  retryLabel?: string;
  retryButton?: ReactNode;
  secondaryAction?: ReactNode | { label: string; onClick: () => void };
  children?: ReactNode;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  icon: Icon = AlertTriangle,
  onRetry,
  retryLabel = 'Try again',
  retryButton,
  secondaryAction,
  children,
  className
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'glass flex flex-col items-center justify-center border-danger-500/30 bg-danger-500/5 px-6 py-10 text-center',
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-danger-500/30 bg-danger-500/15 text-danger-400">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 font-display text-base font-bold text-white">{title}</h3>
      <div className="mt-2 max-w-md text-sm leading-relaxed text-slate-300">{message}</div>
      {children && <div className="mt-4 w-full max-w-md text-left">{children}</div>}
      {(onRetry || retryButton || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {retryButton ? (
            retryButton
          ) : onRetry ? (
            <Button
              variant="secondary"
              onClick={onRetry}
              icon={RefreshCw}
              className="border-danger-400/30 hover:bg-danger-500/10"
            >
              {retryLabel}
            </Button>
          ) : null}
          {secondaryAction &&
            (typeof secondaryAction === 'object' && 'label' in secondaryAction ? (
              <Button variant="ghost" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </Button>
            ) : (
              secondaryAction
            ))}
        </div>
      )}
    </div>
  );
}

/* ── PageHeader ──────────────────────────────────────────────────────── */

export function PageHeader({
  icon: Icon,
  kicker,
  title,
  subtitle,
  actions,
  className
}: {
  icon: LucideIcon;
  kicker?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-proof-500/30 bg-proof-500/12 text-proof-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:h-11 sm:w-11">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold leading-tight tracking-tight text-white sm:text-[23px]">
            {title}
          </h1>
          {subtitle && <div className="mt-0.5 text-sm leading-snug text-slate-400">{subtitle}</div>}
        </div>
      </div>
      {(kicker || actions) && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {kicker && (
            <span className="rounded-md border border-line bg-ink-800/60 px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              {kicker}
            </span>
          )}
          {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
    </div>
  );
}

/* ── Logo ────────────────────────────────────────────────────────────── */

export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  /* Unique mask id per instance — several logos can render on one page. */
  const maskId = `saboot-stamp-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="black" />
          <rect x="10" y="10" width="44" height="44" rx="10" fill="white" />
          <g fill="black">
            <circle cx="23" cy="10" r="3" />
            <circle cx="32" cy="10" r="3" />
            <circle cx="41" cy="10" r="3" />
            <circle cx="23" cy="54" r="3" />
            <circle cx="32" cy="54" r="3" />
            <circle cx="41" cy="54" r="3" />
            <circle cx="10" cy="23" r="3" />
            <circle cx="10" cy="32" r="3" />
            <circle cx="10" cy="41" r="3" />
            <circle cx="54" cy="23" r="3" />
            <circle cx="54" cy="32" r="3" />
            <circle cx="54" cy="41" r="3" />
          </g>
        </mask>
      </defs>
      <rect width="64" height="64" rx="14" fill="var(--cp-surface-2)" />
      <rect
        x="0.5"
        y="0.5"
        width="63"
        height="63"
        rx="13.5"
        fill="none"
        stroke="var(--cp-line-strong)"
      />
      <g mask={`url(#${maskId})`}>
        <rect x="10" y="10" width="44" height="44" fill="var(--cp-accent-solid)" />
      </g>
      <rect
        x="14.5"
        y="14.5"
        width="35"
        height="35"
        rx="6.5"
        fill="none"
        stroke="var(--cp-on-accent)"
        strokeOpacity="0.3"
        strokeWidth="1.5"
      />
      <path
        d="M21.5 33 L29 40.5 L44 23"
        fill="none"
        stroke="var(--cp-on-accent)"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark size={32} />
      <div className="leading-none">
        <div className="font-display text-[17px] font-bold tracking-tight text-white">
          {BRAND.shortName}
          <span className="text-proof-600 dark:text-proof-400">.in</span>
        </div>
        <div className="mt-1 font-mono text-[11px] font-medium uppercase tracking-[0.24em] text-slate-500">
          Proof Suite
        </div>
      </div>
    </div>
  );
}

/* ── AnimatedCheckDraw ────────────────────────────────────────────────── */

export function AnimatedCheckDraw({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <m.circle
        cx="12"
        cy="12"
        r="10"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      />
      <m.path
        d="M8 12.5l2.5 2.5L16 9"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.2, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

/* ── Toasts ──────────────────────────────────────────────────────────── */

export interface ToastPayload {
  tone: 'success' | 'error' | 'info' | 'warn';
  title: string;
  message?: string;
}

interface ToastItem extends ToastPayload {
  id: number;
}

interface ToastApi {
  toast: (t: ToastPayload) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warn: (title: string, message?: string) => void;
}

const ToastCtx = createContext<ToastApi | null>(null);

const pendingToasts: ToastPayload[] = [];
let hasMountedToastProvider = false;

export function notifyToast(payload: ToastPayload): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ToastPayload>('cp-toast', { detail: payload }));
    if (!hasMountedToastProvider) {
      pendingToasts.push(payload);
    }
  }
}

const TOAST_ICONS: Record<ToastItem['tone'], LucideIcon> = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warn: AlertTriangle
};

const TOAST_STYLES: Record<ToastItem['tone'], string> = {
  success: 'border-proof-500/40 text-proof-300',
  error: 'border-danger-500/40 text-danger-300',
  info: 'border-info-500/40 text-info-300',
  warn: 'border-warn-500/40 text-warn-300'
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((t: ToastPayload) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-4), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4200);
  }, []);

  useEffect(() => {
    hasMountedToastProvider = true;
    while (pendingToasts.length > 0) {
      const p = pendingToasts.shift();
      if (p) toast(p);
    }
    const onToastEvent = (e: Event) => {
      const customEvent = e as CustomEvent<ToastPayload>;
      if (customEvent.detail) {
        toast(customEvent.detail);
      }
    };
    const onToastClearEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ match?: string }>;
      const needle = customEvent.detail?.match?.toLowerCase();
      if (needle) {
        setToasts((prev) =>
          prev.filter(
            (x) =>
              !x.title.toLowerCase().includes(needle) &&
              !(x.message ?? '').toLowerCase().includes(needle)
          )
        );
      } else {
        setToasts([]);
      }
    };
    window.addEventListener('cp-toast', onToastEvent);
    window.addEventListener('cp-toast-clear', onToastClearEvent);
    return () => {
      hasMountedToastProvider = false;
      window.removeEventListener('cp-toast', onToastEvent);
      window.removeEventListener('cp-toast-clear', onToastClearEvent);
    };
  }, [toast]);

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      success: (title, message) => toast({ tone: 'success', title, message }),
      error: (title, message) => toast({ tone: 'error', title, message }),
      info: (title, message) => toast({ tone: 'info', title, message }),
      warn: (title, message) => toast({ tone: 'warn', title, message })
    }),
    [toast]
  );

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed right-4 top-16 z-[70] flex w-[min(92vw,360px)] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon = TOAST_ICONS[t.tone];
            return (
              <m.div
                key={t.id}
                layout
                initial={{ opacity: 0, x: 24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  'glass pointer-events-auto flex items-start gap-3 border-l-2 border-line-bright bg-ink-900/95 p-3.5 shadow-xl',
                  t.tone === 'success'
                    ? 'border-l-proof-400'
                    : t.tone === 'error'
                      ? 'border-l-danger-400'
                      : t.tone === 'warn'
                        ? 'border-l-warn-400'
                        : 'border-l-info-400'
                )}
              >
                <Icon
                  className={cn('mt-0.5 h-4.5 w-4.5 shrink-0', TOAST_STYLES[t.tone].split(' ')[1])}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white">{t.title}</div>
                  {t.message && (
                    <div className="mt-0.5 text-xs leading-relaxed text-slate-400">{t.message}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  aria-label="Dismiss notification"
                  className="shrink-0 rounded-md p-1 text-slate-500 transition-colors hover:bg-ink-800 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider>');
  return ctx;
}

/* ── Spinner ─────────────────────────────────────────────────────────── */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-4 w-4 animate-spin text-proof-400', className)} />;
}

export { ErrorBoundary, type ErrorBoundaryProps } from './ErrorBoundary';
