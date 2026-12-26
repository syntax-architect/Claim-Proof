/* IST-first date helpers. Every timestamp shown to the seller is IST. */

const IST = 'Asia/Kolkata';

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});

const monthShortFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST,
  month: 'short'
});

const istShortFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
});

function istParts(d: Date = new Date()): Record<string, string> {
  const map: Record<string, string> = {};
  for (const p of partsFmt.formatToParts(d)) map[p.type] = p.value;
  if (map.hour === '24') map.hour = '00';
  return map;
}

/** `2026-10-31` in IST. */
export function istDateKey(d: Date = new Date()): string {
  const p = istParts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

/** `31-Oct-2026 04:35:12 PM IST` — the live overlay timestamp format. */
export function formatIST(ms: number): string {
  const d = new Date(ms);
  const p = istParts(d);
  const month = monthShortFmt.format(d);
  const h12 = String(Number(p.hour) % 12 === 0 ? 12 : Number(p.hour) % 12).padStart(2, '0');
  const ampm = Number(p.hour) < 12 ? 'AM' : 'PM';
  return `${p.day}-${month}-${p.year} ${h12}:${p.minute}:${p.second} ${ampm} IST`;
}

/** `04:35:12 PM IST` — compact clock format for narrower desktop viewports (<1440px). */
export function formatISTTime(ms: number): string {
  const d = new Date(ms);
  const p = istParts(d);
  const h12 = String(Number(p.hour) % 12 === 0 ? 12 : Number(p.hour) % 12).padStart(2, '0');
  const ampm = Number(p.hour) < 12 ? 'AM' : 'PM';
  return `${h12}:${p.minute}:${p.second} ${ampm} IST`;
}

/** `31 Oct, 4:35 pm IST`. */
export function formatISTShort(ms: number): string {
  return `${istShortFmt.format(new Date(ms))} IST`;
}

/**
 * Formats a timestamp into `YYYY-MM-DDTHH:mm` in IST for HTML datetime-local inputs.
 */
export function formatISTForInput(ms: number): string {
  const p = istParts(new Date(ms));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * Parses a datetime string (e.g. `2026-10-31T16:35`) into epoch ms,
 * interpreting the wall-clock time strictly in Indian Standard Time (UTC+05:30).
 */
export function parseISTDateTime(dateTimeStr: string): number {
  if (!dateTimeStr) return Date.now();
  const clean = dateTimeStr.split('+')[0].split('Z')[0].trim();
  const withSeconds = clean.length === 16 ? `${clean}:00` : clean;
  const isoWithOffset = `${withSeconds}+05:30`;
  const parsed = new Date(isoWithOffset).getTime();
  return isNaN(parsed) ? Date.now() : parsed;
}

/** `31-Oct`. */
export function ddMmm(ms: number): string {
  const d = new Date(ms);
  const p = istParts(d);
  const month = monthShortFmt.format(d);
  return `${p.day}-${month}`;
}

export function msUntil(deadline: number): number {
  return deadline - Date.now();
}

/** `47h 12m 09s` / `12m 03s` / `Expired`. */
export function formatCountdown(msLeft: number): string {
  if (msLeft <= 0) return 'Expired';
  const totalSec = Math.floor(msLeft / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export type DeadlineTone = 'ok' | 'warn' | 'urgent' | 'expired';

export function deadlineTone(msLeft: number): DeadlineTone {
  if (msLeft <= 0) return 'expired';
  if (msLeft <= 6 * 3_600_000) return 'urgent';
  if (msLeft <= 24 * 3_600_000) return 'warn';
  return 'ok';
}

export function greeting(d: Date = new Date()): string {
  const p = istParts(d);
  const h = Number(p.hour);
  if (h < 5) return 'Burning the midnight oil';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
