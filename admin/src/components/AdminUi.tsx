import { useState, type ReactNode } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';

export function Badge({
  tone = 'neutral',
  children
}: {
  tone?: 'neutral' | 'champagne' | 'success' | 'warn' | 'danger' | 'info';
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    neutral: 'border-[#E8E2D4]/15 bg-[#1F2228] text-[#A9A59B]',
    champagne: 'border-[#D4B483]/35 bg-[#D4B483]/12 text-[#E3C896]',
    success: 'border-[#4FA37A]/35 bg-[#4FA37A]/12 text-[#6CC29A]',
    warn: 'border-[#E39A4F]/35 bg-[#E39A4F]/12 text-[#E39A4F]',
    danger: 'border-[#D9534A]/35 bg-[#D9534A]/12 text-[#E88A82]',
    info: 'border-[#7F96AD]/35 bg-[#7F96AD]/12 text-[#9DB1C6]'
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  tone = 'champagne'
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: 'champagne' | 'success' | 'warn' | 'danger' | 'info';
}) {
  const valueTone =
    tone === 'success'
      ? 'text-[#6CC29A]'
      : tone === 'warn'
        ? 'text-[#E39A4F]'
        : tone === 'danger'
          ? 'text-[#E88A82]'
          : tone === 'info'
            ? 'text-[#9DB1C6]'
            : 'text-[#F2EFE8]';
  return (
    <div className="admin-card relative min-w-0 overflow-hidden p-3.5 sm:p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4B483]/45 to-transparent"
      />
      <div className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8F8B82] sm:text-[11px] sm:tracking-[0.14em]">
        {label}
      </div>
      <div className={`mono-tabular mt-1.5 truncate font-display text-lg font-bold sm:mt-2 sm:text-2xl ${valueTone}`}>
        {value}
      </div>
      {sub && <div className="mt-1 line-clamp-2 text-[11px] text-[#A9A59B] sm:text-xs">{sub}</div>}
    </div>
  );
}

/**
 * Masks sensitive values (emails, license keys, tokens) by default.
 * Supports click-to-reveal and optional copy with auto-clear notice.
 */
export function MaskedValue({
  value,
  kind = 'token',
  copyable = false,
  className = ''
}: {
  value: string;
  kind?: 'email' | 'token';
  copyable?: boolean;
  className?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  const maskValue = (raw: string) => {
    if (!raw) return '—';
    if (kind === 'email' && raw.includes('@')) {
      const [local, domain] = raw.split('@');
      return `${local.slice(0, 2)}•••@${domain}`;
    }
    if (raw.length <= 10) return '••••••••';
    return `${raw.slice(0, 6)}••••••${raw.slice(-4)}`;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard write may be denied in restricted browser contexts
    }
  };

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono ${className}`}>
      <span>{revealed ? value : maskValue(value)}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setRevealed((v) => !v);
        }}
        aria-label={revealed ? 'Hide sensitive value' : 'Reveal sensitive value'}
        title={revealed ? 'Hide' : 'Reveal'}
        className="rounded p-0.5 text-[#8F8B82] hover:bg-[#1F2228] hover:text-[#E3C896]"
      >
        {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
      </button>
      {copyable && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handleCopy();
          }}
          aria-label="Copy sensitive value"
          title={copied ? 'Copied (clear clipboard after use)' : 'Copy'}
          className="rounded p-0.5 text-[#8F8B82] hover:bg-[#1F2228] hover:text-[#E3C896]"
        >
          {copied ? <Check className="h-3 w-3 text-[#6CC29A]" /> : <Copy className="h-3 w-3" />}
        </button>
      )}
    </span>
  );
}
