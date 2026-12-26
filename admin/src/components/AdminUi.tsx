import type { ReactNode } from 'react';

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
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${styles[tone]}`}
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
    <div className="admin-card p-5">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8F8B82]">
        {label}
      </div>
      <div className={`mono-tabular mt-2 font-display text-2xl font-bold ${valueTone}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-[#A9A59B]">{sub}</div>}
    </div>
  );
}
