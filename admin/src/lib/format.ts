/* Indian Rupee (integer paise) & IST timestamp formatters + safe CSV escaping. */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0
});

const inrDecimalFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatPaiseINR(paise: number, showDecimals = false): string {
  const safe = Number.isFinite(paise) ? paise : 0;
  const rupees = safe / 100;
  return showDecimals ? inrDecimalFormatter.format(rupees) : inrFormatter.format(rupees);
}

const istParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});

export function formatIST(epochMs: number): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '—';
  const parts = istParts.formatToParts(new Date(epochMs));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.day}-${map.month}-${map.year} ${map.hour}:${map.minute}:${map.second} IST`;
}

const istShortParts = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
});

export function formatISTShort(epochMs: number): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '—';
  return `${istShortParts.format(new Date(epochMs))} IST`;
}

export function formatRelativeDays(expiresAt: number, now: number = Date.now()): string {
  if (!expiresAt || !Number.isFinite(expiresAt)) return '—';
  const diffDays = Math.ceil((expiresAt - now) / 86_400_000);
  if (diffDays < 0) return `Expired ${Math.abs(diffDays)}d ago`;
  if (diffDays === 0) return 'Expires today';
  return `${diffDays}d left`;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and quotes RFC 4180 cells.
 */
export function csvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
