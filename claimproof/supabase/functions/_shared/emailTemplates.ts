// ═══════════════════════════════════════════════════════════════════════
// SABOOT.in — Transactional & Lifecycle Email Templates (Pure)
// Responsive Obsidian & Champagne table-based HTML + plain-text emails.
//
// Compatible with both Deno (Supabase Edge Functions) and Node.js / Vitest.
// Zero external dependencies; zero Deno-only globals.
//
// Rules enforced:
// - Verified brand facts only (no hardcoded phone numbers, no GST/ITC claims)
// - IST timestamps explicitly labeled "IST" (DD-MMM-YYYY HH:mm:ss IST)
// - Integer paise formatted as ₹ with en-IN grouping
// - Strict HTML escaping on every dynamic input (XSS protection)
// - Local-first privacy reassurance on expiry/cancel/refund/revocation/seats
// ═══════════════════════════════════════════════════════════════════════

export const SABOOT_BRAND = 'SABOOT';
export const SABOOT_SITE_URL = 'https://saboot.in';
export const SABOOT_APP_URL = 'https://app.saboot.in';
export const SABOOT_SUPPORT_EMAIL = 'support@saboot.in';
export const SABOOT_DEFAULT_FROM_EMAIL = 'licenses@saboot.in';
export const SABOOT_OPERATING_HOURS = 'Monday – Saturday, 9:30 AM – 7:30 PM IST';
export const SABOOT_OPERATING_LOCATION = 'West Bengal, India';
export const SABOOT_REFUND_POLICY_URL = 'https://saboot.in/refund';
export const SUBSCRIPTION_GRACE_PERIOD_DAYS = 3;

export const PLAN_DISPLAY_NAMES: Record<string, string> = {
  free: 'Free Forever',
  starter: 'Starter Station',
  claimradar: 'ClaimRadar Pro',
  warehouse: 'Warehouse 3-Table Pack'
};

export interface EmailTemplateOutput {
  subject: string;
  previewText: string;
  html: string;
  text: string;
}

export type ResendSendResult = { ok: boolean; id?: string; error?: string };

const IST_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getPlanDisplayName(plan: string): string {
  const key = String(plan ?? '').trim().toLowerCase();
  return PLAN_DISPLAY_NAMES[key] ?? (plan || 'SABOOT Plan');
}

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderLine(value: string): string {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/—/g, '-')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function safeHref(url: string): string {
  const trimmed = String(url ?? '').trim();
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return escapeHtml(SABOOT_SITE_URL);
}

/**
 * Formats integer paise strictly as Indian Rupee (₹) with en-IN grouping.
 * Example: 449900 -> "₹4,499", 12345600 -> "₹1,23,456", 12345 -> "₹123.45".
 */
export function formatInrFromPaise(paise: number): string {
  if (typeof paise !== 'number' || !Number.isFinite(paise) || !Number.isInteger(paise)) {
    return '₹0';
  }
  const rupees = paise / 100;
  const hasDecimals = paise % 100 !== 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0
  }).format(rupees);
  return formatted;
}

/**
 * Pure IST timestamp formatter (UTC+05:30, no DST, zero locale quirks).
 * Accepts ISO date strings, Unix seconds (< 1e12), or Unix milliseconds (>= 1e12).
 */
export function formatIstTimestamp(unixMsOrSecondsOrIso: string | number): string {
  let ms: number;
  if (typeof unixMsOrSecondsOrIso === 'number') {
    if (!Number.isFinite(unixMsOrSecondsOrIso) || unixMsOrSecondsOrIso <= 0) return '—';
    ms = unixMsOrSecondsOrIso < 1e12 ? unixMsOrSecondsOrIso * 1000 : unixMsOrSecondsOrIso;
  } else {
    ms = Date.parse(String(unixMsOrSecondsOrIso ?? ''));
  }
  if (!Number.isFinite(ms)) return '—';
  const ist = new Date(ms + 5.5 * 3600 * 1000);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mmm = IST_MONTHS[ist.getUTCMonth()] ?? 'Jan';
  const yyyy = ist.getUTCFullYear();
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const min = String(ist.getUTCMinutes()).padStart(2, '0');
  const ss = String(ist.getUTCSeconds()).padStart(2, '0');
  return `${dd}-${mmm}-${yyyy} ${hh}:${min}:${ss} IST`;
}

function formatSeatLabel(seats: number): string {
  const safeSeats = Number.isFinite(seats) && seats >= 1 ? Math.floor(seats) : 1;
  return `${safeSeats} PC workstation${safeSeats === 1 ? '' : 's'}`;
}

function formatPassOrInterval(interval?: string, isRecurring = false): string {
  const norm = String(interval ?? '').trim().toLowerCase();
  if (norm === 'monthly' || norm === 'month') {
    return isRecurring ? 'Monthly subscription' : '30-day pass (no auto-debit)';
  }
  if (norm === 'annual' || norm === 'yearly' || norm === 'year') {
    return isRecurring ? 'Annual subscription' : 'Annual plan (365 days)';
  }
  return isRecurring ? 'Recurring subscription' : 'Standard plan';
}

/* ── Shared Obsidian & Champagne responsive table-based layout ───────── */

interface DetailRow {
  label: string;
  value: string;
  highlight?: boolean;
  mono?: boolean;
}

interface LayoutOptions {
  eyebrow?: string;
  title: string;
  previewText: string;
  greeting?: string;
  intro: string;
  rows?: DetailRow[];
  codeBox?: { label: string; value: string };
  callout?: { tone: 'info' | 'warning' | 'danger' | 'success'; title: string; body: string };
  stepsTitle?: string;
  steps?: string[];
  extraParagraphs?: string[];
  cta?: { label: string; url: string };
  secondaryNote?: string;
  includeVaultReassurance?: boolean;
  includeRefundLink?: boolean;
  isInternalAlert?: boolean;
}

function renderRowsHtml(rows: DetailRow[]): string {
  if (rows.length === 0) return '';
  const body = rows
    .map((row, idx) => {
      const borderStyle =
        idx < rows.length - 1 ? 'border-bottom:1px solid #232730;' : '';
      const valColor = row.highlight ? '#E3C896' : '#F2EFE8';
      const fontFamily = row.mono
        ? 'font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;'
        : 'font-size:13px;';
      return (
        `<tr>` +
        `<td style="padding:10px 0;${borderStyle}color:#9DA3AE;font-size:13px;vertical-align:top;">${escapeHtml(row.label)}</td>` +
        `<td style="padding:10px 0 10px 16px;${borderStyle}color:${valColor};${fontFamily}font-weight:600;text-align:right;vertical-align:top;word-break:break-word;">${escapeHtml(row.value)}</td>` +
        `</tr>`
      );
    })
    .join('');

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background:#101216;border:1px solid #232730;border-radius:10px;margin:20px 0;">` +
    `<tr><td style="padding:4px 16px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">${body}</table>` +
    `</td></tr></table>`
  );
}

function renderCalloutHtml(callout: NonNullable<LayoutOptions['callout']>): string {
  const palette = {
    info: { bg: '#181B22', border: '#384152', title: '#E3C896' },
    success: { bg: '#131D18', border: '#2D5A43', title: '#86EFAC' },
    warning: { bg: '#1E1A12', border: '#6E5528', title: '#E3C896' },
    danger: { bg: '#211416', border: '#6E2D36', title: '#FCA5A5' }
  }[callout.tone];

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:18px 0;">` +
    `<tr><td style="background:${palette.bg};border:1px solid ${palette.border};border-radius:10px;padding:14px 16px;">` +
    `<div style="font-size:13px;font-weight:700;color:${palette.title};margin:0 0 4px;">${escapeHtml(callout.title)}</div>` +
    `<div style="font-size:13px;line-height:1.55;color:#F2EFE8;">${escapeHtml(callout.body)}</div>` +
    `</td></tr></table>`
  );
}

function renderCodeBoxHtml(codeBox: NonNullable<LayoutOptions['codeBox']>): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:20px 0;">` +
    `<tr><td style="background:#0F1115;border:1px solid #4A3E2A;border-radius:10px;padding:14px 16px;">` +
    `<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#9DA3AE;margin:0 0 8px;">${escapeHtml(codeBox.label)}</div>` +
    `<pre style="margin:0;white-space:pre-wrap;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;line-height:1.5;color:#E3C896;">${escapeHtml(codeBox.value)}</pre>` +
    `</td></tr></table>`
  );
}

function renderStepsHtml(title: string, steps: string[]): string {
  if (steps.length === 0) return '';
  const items = steps
    .map(
      (step, idx) =>
        `<tr>` +
        `<td style="padding:5px 10px 5px 0;vertical-align:top;width:24px;">` +
        `<span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:999px;background:#232018;border:1px solid #5B4A2D;color:#E3C896;font-size:11px;font-weight:700;">${idx + 1}</span>` +
        `</td>` +
        `<td style="padding:5px 0;font-size:13px;line-height:1.55;color:#D6D3CB;vertical-align:top;">${escapeHtml(step)}</td>` +
        `</tr>`
    )
    .join('');

  return (
    `<div style="margin:20px 0 16px;">` +
    `<h3 style="margin:0 0 10px;font-size:14px;font-weight:700;color:#F2EFE8;">${escapeHtml(title)}</h3>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">${items}</table>` +
    `</div>`
  );
}

function renderEmailLayout(opts: LayoutOptions): { html: string; text: string; previewText: string } {
  const safePreview = sanitizeHeaderLine(opts.previewText);

  const eyebrowHtml = opts.eyebrow
    ? `<div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#221E16;border:1px solid #4A3E2A;color:#E3C896;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 14px;">${escapeHtml(opts.eyebrow)}</div>`
    : '';

  const greetingHtml = opts.greeting
    ? `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#F2EFE8;">${escapeHtml(opts.greeting)}</p>`
    : '';

  const extraHtml = (opts.extraParagraphs ?? [])
    .map(
      (p) =>
        `<p style="margin:12px 0;font-size:13px;line-height:1.6;color:#D6D3CB;">${escapeHtml(p)}</p>`
    )
    .join('');

  const ctaHtml = opts.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 16px;">` +
      `<tr><td style="background:#E3C896;border-radius:8px;">` +
      `<a href="${safeHref(opts.cta.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#0B0C0E;text-decoration:none;border-radius:8px;">${escapeHtml(opts.cta.label)}</a>` +
      `</td></tr></table>`
    : '';

  const vaultHtml = opts.includeVaultReassurance
    ? `<div style="margin:16px 0 0;padding:12px 14px;border-radius:8px;background:#101216;border-left:3px solid #E3C896;font-size:12px;line-height:1.55;color:#D6D3CB;">` +
      `<strong style="color:#F2EFE8;">Your videos stay safe on your PC.</strong> SABOOT works locally on your computer. Your existing Vault videos and order records are never uploaded and are never deleted when a plan expires, cancels, refunds, or signs out.` +
      `</div>`
    : '';

  const secondaryNoteHtml = opts.secondaryNote
    ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.55;color:#9DA3AE;">${escapeHtml(opts.secondaryNote)}</p>`
    : '';

  const footerLinks = opts.includeRefundLink
    ? `<a href="${safeHref(SABOOT_APP_URL)}" style="color:#E3C896;text-decoration:none;">Open App</a>` +
      ` &nbsp;&middot;&nbsp; ` +
      `<a href="${safeHref(SABOOT_REFUND_POLICY_URL)}" style="color:#E3C896;text-decoration:none;">Refund Policy</a>` +
      ` &nbsp;&middot;&nbsp; ` +
      `<a href="mailto:${escapeHtml(SABOOT_SUPPORT_EMAIL)}" style="color:#E3C896;text-decoration:none;">${escapeHtml(SABOOT_SUPPORT_EMAIL)}</a>`
    : `<a href="${safeHref(SABOOT_SITE_URL)}" style="color:#E3C896;text-decoration:none;">saboot.in</a>` +
      ` &nbsp;&middot;&nbsp; ` +
      `<a href="mailto:${escapeHtml(SABOOT_SUPPORT_EMAIL)}" style="color:#E3C896;text-decoration:none;">${escapeHtml(SABOOT_SUPPORT_EMAIL)}</a>`;

  const footerBody = opts.isInternalAlert
    ? `Internal operational alert from ${escapeHtml(SABOOT_BRAND)}. Do not forward customer details externally.`
    : `Need help? Email <a href="mailto:${escapeHtml(SABOOT_SUPPORT_EMAIL)}" style="color:#E3C896;text-decoration:none;">${escapeHtml(SABOOT_SUPPORT_EMAIL)}</a>.<br />` +
      `Support hours: ${escapeHtml(SABOOT_OPERATING_HOURS)}<br />` +
      `${escapeHtml(SABOOT_BRAND)} &middot; ${escapeHtml(SABOOT_OPERATING_LOCATION)}<br />` +
      `<span style="display:inline-block;margin-top:8px;">${footerLinks}</span>`;

  const html =
    `<!DOCTYPE html>` +
    `<html lang="en">` +
    `<head>` +
    `<meta charset="utf-8" />` +
    `<meta name="viewport" content="width=device-width,initial-scale=1.0" />` +
    `<meta http-equiv="X-UA-Compatible" content="IE=edge" />` +
    `<title>${escapeHtml(opts.title)}</title>` +
    `</head>` +
    `<body style="margin:0;padding:0;background-color:#0B0C0E;color:#F2EFE8;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased;">` +
    `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#0B0C0E;">${escapeHtml(safePreview)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;background-color:#0B0C0E;">` +
    `<tr><td align="center" style="padding:28px 16px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;border-collapse:collapse;">` +
    // Brand Header
    `<tr><td style="padding:0 0 18px 4px;">` +
    `<a href="${safeHref(SABOOT_SITE_URL)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:#F2EFE8;">` +
    `<span style="font-size:18px;font-weight:800;letter-spacing:0.12em;color:#E3C896;">${escapeHtml(SABOOT_BRAND)}</span>` +
    `</a>` +
    `<span style="font-size:11px;color:#9DA3AE;margin-left:10px;letter-spacing:0.04em;">Local-First Proof Studio</span>` +
    `</td></tr>` +
    // Card
    `<tr><td style="background-color:#14161A;border:1px solid #262A33;border-radius:14px;padding:28px 24px;">` +
    eyebrowHtml +
    `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:700;color:#F2EFE8;">${escapeHtml(opts.title)}</h1>` +
    greetingHtml +
    `<p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#D6D3CB;">${escapeHtml(opts.intro)}</p>` +
    (opts.callout ? renderCalloutHtml(opts.callout) : '') +
    (opts.rows && opts.rows.length > 0 ? renderRowsHtml(opts.rows) : '') +
    (opts.codeBox ? renderCodeBoxHtml(opts.codeBox) : '') +
    (opts.steps && opts.steps.length > 0
      ? renderStepsHtml(opts.stepsTitle ?? 'Next steps', opts.steps)
      : '') +
    extraHtml +
    ctaHtml +
    vaultHtml +
    secondaryNoteHtml +
    `</td></tr>` +
    // Footer
    `<tr><td style="padding:20px 8px 0;text-align:center;font-size:12px;line-height:1.6;color:#9DA3AE;">` +
    footerBody +
    `</td></tr>` +
    `</table>` +
    `</td></tr></table>` +
    `</body></html>`;

  const textParts: string[] = [];
  if (opts.eyebrow) textParts.push(`[${opts.eyebrow.toUpperCase()}]`);
  textParts.push(opts.title);
  textParts.push('');
  if (opts.greeting) {
    textParts.push(opts.greeting);
    textParts.push('');
  }
  textParts.push(opts.intro);

  if (opts.callout) {
    textParts.push('');
    textParts.push(`${opts.callout.title}: ${opts.callout.body}`);
  }
  if (opts.rows && opts.rows.length > 0) {
    textParts.push('');
    for (const row of opts.rows) {
      textParts.push(`${row.label}: ${row.value}`);
    }
  }
  if (opts.codeBox) {
    textParts.push('');
    textParts.push(`${opts.codeBox.label}:`);
    textParts.push(opts.codeBox.value);
  }
  if (opts.steps && opts.steps.length > 0) {
    textParts.push('');
    textParts.push(`${opts.stepsTitle ?? 'Next steps'}:`);
    opts.steps.forEach((step, idx) => textParts.push(`${idx + 1}. ${step}`));
  }
  for (const p of opts.extraParagraphs ?? []) {
    textParts.push('');
    textParts.push(p);
  }
  if (opts.cta) {
    textParts.push('');
    textParts.push(`${opts.cta.label}: ${opts.cta.url}`);
  }
  if (opts.includeVaultReassurance) {
    textParts.push('');
    textParts.push(
      'Your videos stay safe on your PC. SABOOT works locally, and existing Vault videos are never uploaded or deleted when a plan expires, cancels, refunds, or signs out.'
    );
  }
  if (opts.secondaryNote) {
    textParts.push('');
    textParts.push(opts.secondaryNote);
  }
  textParts.push('');
  if (opts.isInternalAlert) {
    textParts.push(`Internal alert from ${SABOOT_BRAND}. Handle customer data privately.`);
  } else {
    textParts.push(`Support: ${SABOOT_SUPPORT_EMAIL}`);
    textParts.push(`Hours: ${SABOOT_OPERATING_HOURS}`);
    textParts.push(`Location: ${SABOOT_OPERATING_LOCATION}`);
    if (opts.includeRefundLink) {
      textParts.push(`Refund Policy: ${SABOOT_REFUND_POLICY_URL}`);
    }
    textParts.push(`App: ${SABOOT_APP_URL}`);
  }

  return { html, text: textParts.join('\n'), previewText: safePreview };
}

/* ── Resend API sender (pure fetch injection, secret scrubbing) ──────── */

export async function sendEmailViaResend(params: {
  apiKey: string;
  fromEmail?: string;
  to: string | string[];
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  redactValues?: string[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<ResendSendResult> {
  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const recipients = (Array.isArray(params.to) ? params.to : [params.to])
    .map((addr) => addr.trim())
    .filter(Boolean);

  if (recipients.length === 0) {
    return { ok: false, error: 'Missing recipient email address' };
  }

  const fromEmail = (params.fromEmail ?? '').trim() || SABOOT_DEFAULT_FROM_EMAIL;
  const redactions = [params.apiKey, ...(params.redactValues ?? [])].filter(
    (s): s is string => typeof s === 'string' && s.length > 0
  );
  const scrub = (raw: string): string => {
    let out = raw;
    for (const secret of redactions) {
      out = out.replaceAll(secret, '[REDACTED]');
    }
    return out;
  };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller
    ? setTimeout(() => controller.abort(), params.timeoutMs ?? 10_000)
    : undefined;

  try {
    const bodyPayload: Record<string, unknown> = {
      from: fromEmail,
      to: recipients,
      subject: sanitizeHeaderLine(params.subject),
      html: params.html,
      text: params.text
    };
    if (params.replyTo && params.replyTo.trim()) {
      bodyPayload.reply_to = params.replyTo.trim();
    }

    const res = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(bodyPayload),
      signal: controller?.signal
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const scrubbed = scrub(errText).slice(0, 200);
      return {
        ok: false,
        error: `Resend HTTP ${res.status}${scrubbed ? `: ${scrubbed}` : ''}`
      };
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, id: data?.id };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Resend network error';
    return { ok: false, error: scrub(rawMsg) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ── 14 Transactional & Lifecycle Email Templates ────────────────────── */

/** 1. Purchase receipt + ES256 license key delivery */
export function buildLicenseDeliveryEmail(params: {
  plan: string;
  seats: number;
  expiresAtIso: string;
  jti: string;
  token: string;
  paymentId?: string;
  amountPaise?: number;
  interval?: 'monthly' | 'annual' | string;
  purchasedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const seatLabel = formatSeatLabel(params.seats);
  const validUntilIst = formatIstTimestamp(params.expiresAtIso);
  const purchasedAtIst = params.purchasedAt ? formatIstTimestamp(params.purchasedAt) : undefined;
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Workstation Seats', value: seatLabel }
  ];
  if (params.interval) {
    rows.push({ label: 'Billing', value: formatPassOrInterval(params.interval) });
  }
  if (typeof params.amountPaise === 'number' && Number.isInteger(params.amountPaise)) {
    rows.push({ label: 'Amount Paid', value: formatInrFromPaise(params.amountPaise) });
  }
  if (params.paymentId) {
    rows.push({ label: 'Razorpay Payment ID', value: params.paymentId, mono: true });
  }
  if (purchasedAtIst && purchasedAtIst !== '—') {
    rows.push({ label: 'Purchased At', value: purchasedAtIst });
  }
  rows.push({ label: 'Valid Until', value: validUntilIst, highlight: true });
  rows.push({ label: 'License ID', value: params.jti, mono: true });

  const subject = sanitizeHeaderLine(`Your SABOOT ${planName} License Key (${seatLabel})`);
  const rendered = renderEmailLayout({
    eyebrow: 'Payment Confirmed',
    title: `Your SABOOT ${planName} License Key`,
    previewText: `Your payment is confirmed. Activate ${planName} (${seatLabel}) offline using the ES256 key inside.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro:
      'Thank you for purchasing SABOOT. Your payment is confirmed and your offline-verifiable ES256 license key is ready to activate.',
    rows,
    codeBox: { label: 'ES256 License Key', value: params.token },
    stepsTitle: 'Activate in 3 steps',
    steps: [
      `Open SABOOT (${SABOOT_APP_URL}) and go to Pricing & License.`,
      'Paste the full ES256 License Key above into the activation box.',
      'Click "Activate License". Your plan works completely offline on this PC immediately.'
    ],
    cta: { label: 'Open SABOOT App', url: SABOOT_APP_URL },
    extraParagraphs: [
      'First-time annual orders include a 7-day money-back guarantee. Monthly plans are 30-day passes with no auto-debit.'
    ],
    secondaryNote:
      'Keep this email safe if you ever need to re-activate on a replacement workstation.',
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 2. Plan upgrade confirmation (old plan -> new plan) */
export function buildPlanUpgradeEmail(params: {
  oldPlan: string;
  newPlan: string;
  newSeats: number;
  expiresAtIso: string;
  jti: string;
  token: string;
  paymentId?: string;
  amountPaise?: number;
  upgradedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const oldPlanName = getPlanDisplayName(params.oldPlan);
  const newPlanName = getPlanDisplayName(params.newPlan);
  const seatLabel = formatSeatLabel(params.newSeats);
  const validUntilIst = formatIstTimestamp(params.expiresAtIso);
  const upgradedAtIst = params.upgradedAt ? formatIstTimestamp(params.upgradedAt) : undefined;

  const rows: DetailRow[] = [
    { label: 'Previous Plan', value: oldPlanName },
    { label: 'New Plan', value: newPlanName, highlight: true },
    { label: 'Workstation Seats', value: seatLabel }
  ];
  if (typeof params.amountPaise === 'number' && Number.isInteger(params.amountPaise)) {
    rows.push({ label: 'Amount Paid', value: formatInrFromPaise(params.amountPaise) });
  }
  if (params.paymentId) {
    rows.push({ label: 'Razorpay Payment ID', value: params.paymentId, mono: true });
  }
  if (upgradedAtIst && upgradedAtIst !== '—') {
    rows.push({ label: 'Upgraded At', value: upgradedAtIst });
  }
  rows.push({ label: 'Valid Until', value: validUntilIst, highlight: true });
  rows.push({ label: 'License ID', value: params.jti, mono: true });

  const subject = sanitizeHeaderLine(`SABOOT Plan Upgraded: ${oldPlanName} to ${newPlanName}`);
  const rendered = renderEmailLayout({
    eyebrow: 'Plan Upgraded',
    title: `You are now on ${newPlanName}`,
    previewText: `Upgraded from ${oldPlanName} to ${newPlanName} with ${seatLabel}. Paste your new ES256 key to refresh.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `Your upgrade from ${oldPlanName} to ${newPlanName} is complete. Paste the updated ES256 license key below in SABOOT to activate the new features and workstation seats.`,
    rows,
    codeBox: { label: 'Updated ES256 License Key', value: params.token },
    stepsTitle: 'Activate your upgraded plan',
    steps: [
      `Open SABOOT (${SABOOT_APP_URL}) and go to Pricing & License.`,
      'Replace your old key by pasting the updated ES256 License Key above.',
      'Click "Activate License". All existing local recordings remain untouched.'
    ],
    cta: { label: 'Open SABOOT App', url: SABOOT_APP_URL },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 3. Recurring subscription renewal receipt + refreshed ES256 key */
export function buildSubscriptionRenewalEmail(params: {
  plan: string;
  seats: number;
  validUntilIso: string;
  jti?: string;
  token?: string;
  paymentId?: string;
  amountPaise?: number;
  interval?: 'monthly' | 'annual' | string;
  chargedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const seatLabel = formatSeatLabel(params.seats);
  const validUntilIst = formatIstTimestamp(params.validUntilIso);
  const chargedAtIst = params.chargedAt ? formatIstTimestamp(params.chargedAt) : undefined;

  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Workstation Seats', value: seatLabel },
    { label: 'Billing Cycle', value: formatPassOrInterval(params.interval, true) }
  ];
  if (typeof params.amountPaise === 'number' && Number.isInteger(params.amountPaise)) {
    rows.push({ label: 'Amount Charged', value: formatInrFromPaise(params.amountPaise) });
  }
  if (params.paymentId) {
    rows.push({ label: 'Razorpay Payment ID', value: params.paymentId, mono: true });
  }
  if (chargedAtIst && chargedAtIst !== '—') {
    rows.push({ label: 'Renewed At', value: chargedAtIst });
  }
  rows.push({ label: 'Valid Until', value: validUntilIst, highlight: true });
  if (params.jti) {
    rows.push({ label: 'License ID', value: params.jti, mono: true });
  }

  const subject = sanitizeHeaderLine(`SABOOT ${planName} Renewal Receipt`);
  const rendered = renderEmailLayout({
    eyebrow: 'Renewal Confirmed',
    title: `Your ${planName} plan has renewed`,
    previewText: `Renewal payment received. Access extended until ${validUntilIst}.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `Your recurring renewal payment for SABOOT ${planName} succeeded. Your access now runs until ${validUntilIst} (including the ${SUBSCRIPTION_GRACE_PERIOD_DAYS}-day grace period).`,
    rows,
    codeBox: params.token
      ? { label: 'Refreshed ES256 License Key', value: params.token }
      : undefined,
    stepsTitle: 'Keep your PCs up to date',
    steps: params.token
      ? [
          `If your PC is online and signed in, SABOOT refreshes your license automatically.`,
          `If a workstation runs strictly offline, open Pricing & License in SABOOT and paste the refreshed key above.`
        ]
      : [
          `Open SABOOT (${SABOOT_APP_URL}) while online to sync your renewed expiry date.`
        ],
    cta: { label: 'Open SABOOT App', url: SABOOT_APP_URL },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 4. Expiry reminder (7-day or 1-day before expiry for 30-day passes & annual plans) */
export function buildExpiryReminderEmail(params: {
  plan: string;
  daysLeft: number;
  expiresAtIso: string;
  interval?: 'monthly' | 'annual' | string;
  renewUrl?: string;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const days = Math.max(0, Math.floor(params.daysLeft));
  const expiresAtIst = formatIstTimestamp(params.expiresAtIso);
  const whenLabel =
    days <= 0 ? 'today' : days === 1 ? 'in 1 day' : `in ${days} days`;
  const renewUrl = params.renewUrl ?? `${SABOOT_APP_URL}/#/pricing`;

  const subject = sanitizeHeaderLine(`Action needed: Your SABOOT ${planName} expires ${whenLabel}`);
  const rendered = renderEmailLayout({
    eyebrow: days <= 1 ? 'Expires Soon' : 'Renewal Reminder',
    title: `Your ${planName} plan expires ${whenLabel}`,
    previewText: `Renew before ${expiresAtIst} to keep paid tools active. Existing Vault videos stay safe on your PC.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `Your SABOOT ${planName} (${formatPassOrInterval(params.interval)}) is scheduled to end on ${expiresAtIst}. Renew before expiry so your packing station keeps running without switching back to Free Forever.`,
    rows: [
      { label: 'Plan', value: planName },
      { label: 'Billing', value: formatPassOrInterval(params.interval) },
      { label: 'Expires At', value: expiresAtIst, highlight: true }
    ],
    stepsTitle: 'How to renew',
    steps: [
      `Open Pricing & License at ${renewUrl}.`,
      'Choose a 30-day pass (no auto-debit) or annual plan and complete payment via Razorpay.',
      'Paste your new license key in SABOOT to continue without interruption.'
    ],
    cta: { label: 'Renew My Plan', url: renewUrl },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 5. Payment failed / subscription halted (3-day grace period + retry steps) */
export function buildPaymentFailedGraceEmail(params: {
  plan: string;
  graceDays?: number;
  graceEndsAtIso?: string;
  paymentId?: string;
  failureReason?: string;
  retryUrl?: string;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const graceDays = params.graceDays ?? SUBSCRIPTION_GRACE_PERIOD_DAYS;
  const retryUrl = params.retryUrl ?? `${SABOOT_APP_URL}/#/pricing`;
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Grace Period', value: `${graceDays} days`, highlight: true }
  ];
  if (params.graceEndsAtIso) {
    rows.push({ label: 'Access Until', value: formatIstTimestamp(params.graceEndsAtIso) });
  }
  if (params.paymentId) {
    rows.push({ label: 'Payment Reference', value: params.paymentId, mono: true });
  }
  if (params.failureReason) {
    rows.push({ label: 'Bank / Razorpay Note', value: params.failureReason });
  }

  const subject = sanitizeHeaderLine(`Payment failed for SABOOT ${planName} (${graceDays}-day grace active)`);
  const rendered = renderEmailLayout({
    eyebrow: 'Payment Attention Needed',
    title: 'We could not process your renewal payment',
    previewText: `Your ${planName} access stays on during a ${graceDays}-day grace period. Retry payment to avoid interruption.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `Your latest payment for SABOOT ${planName} did not go through. To protect your packing workflow, your license stays active during a ${graceDays}-day grace period while you retry.`,
    callout: {
      tone: 'warning',
      title: `${graceDays}-day grace period active`,
      body: 'Retry your payment before the grace window ends so your workstations keep all paid tools active.'
    },
    rows,
    stepsTitle: 'How to fix this',
    steps: [
      'Check that your UPI app, bank account, or card allows the payment and has enough balance.',
      `Open ${retryUrl} to complete the payment or update your payment method.`,
      `If the amount was deducted from your bank, email ${SABOOT_SUPPORT_EMAIL} with the payment reference above.`
    ],
    cta: { label: 'Retry Payment', url: retryUrl },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 6. Subscription cancelled confirmation */
export function buildSubscriptionCancelledEmail(params: {
  plan: string;
  accessUntilIso?: string;
  cancelledAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const rows: DetailRow[] = [{ label: 'Plan', value: planName }];
  if (params.cancelledAt) {
    rows.push({ label: 'Cancelled At', value: formatIstTimestamp(params.cancelledAt) });
  }
  if (params.accessUntilIso) {
    rows.push({
      label: 'Access Until',
      value: formatIstTimestamp(params.accessUntilIso),
      highlight: true
    });
  }

  const subject = sanitizeHeaderLine(`Your SABOOT ${planName} subscription is cancelled`);
  const rendered = renderEmailLayout({
    eyebrow: 'Subscription Cancelled',
    title: 'Cancellation confirmed',
    previewText: `Your ${planName} subscription will not bill again. Existing local Vault videos remain safe on your PC.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `Your recurring SABOOT ${planName} subscription has been cancelled. You will not be billed again.`,
    rows,
    extraParagraphs: [
      params.accessUntilIso
        ? `You can continue using ${planName} until ${formatIstTimestamp(params.accessUntilIso)}. After that, SABOOT moves to the Free Forever tier automatically.`
        : 'After your current paid period ends, SABOOT moves to the Free Forever tier automatically.',
      `If you change your mind later, you can pick up a 30-day pass or annual plan anytime at ${SABOOT_APP_URL}/#/pricing.`
    ],
    cta: { label: 'View Plans', url: `${SABOOT_APP_URL}/#/pricing` },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 7. Refund processed confirmation */
export function buildRefundProcessedEmail(params: {
  plan: string;
  amountPaise?: number;
  paymentId?: string;
  refundId?: string;
  processedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'License Status', value: 'Reverted to Free Forever' }
  ];
  if (typeof params.amountPaise === 'number' && Number.isInteger(params.amountPaise)) {
    rows.push({ label: 'Refund Amount', value: formatInrFromPaise(params.amountPaise), highlight: true });
  }
  if (params.refundId) {
    rows.push({ label: 'Refund ID', value: params.refundId, mono: true });
  }
  if (params.paymentId) {
    rows.push({ label: 'Razorpay Payment ID', value: params.paymentId, mono: true });
  }
  if (params.processedAt) {
    rows.push({ label: 'Processed At', value: formatIstTimestamp(params.processedAt) });
  }

  const subject = sanitizeHeaderLine(`Refund processed for SABOOT ${planName}`);
  const rendered = renderEmailLayout({
    eyebrow: 'Refund Processed',
    title: 'Your refund has been initiated',
    previewText: `Refund initiated via Razorpay (5-7 business days). Your license is back on Free Forever and local videos stay safe.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro:
      'Your refund has been processed through Razorpay and will reflect in your original payment method within 5–7 business days depending on your bank.',
    rows,
    extraParagraphs: [
      `Your ${planName} license key has been turned off and SABOOT reverts to the Free Forever tier.`,
      `Full terms are available at ${SABOOT_REFUND_POLICY_URL}. If the credit does not show after 7 business days, email ${SABOOT_SUPPORT_EMAIL} with your Refund ID.`
    ],
    cta: { label: 'Read Refund Policy', url: SABOOT_REFUND_POLICY_URL },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 8. License revoked (dispute lost / manual revoke) */
export function buildLicenseRevokedEmail(params: {
  plan: string;
  jti?: string;
  paymentId?: string;
  reason: string;
  revokedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Reason', value: params.reason },
    { label: 'License Status', value: 'Revoked (Free Forever active)' }
  ];
  if (params.jti) {
    rows.push({ label: 'License ID', value: params.jti, mono: true });
  }
  if (params.paymentId) {
    rows.push({ label: 'Razorpay Payment ID', value: params.paymentId, mono: true });
  }
  if (params.revokedAt) {
    rows.push({ label: 'Revoked At', value: formatIstTimestamp(params.revokedAt) });
  }

  const subject = sanitizeHeaderLine(`Important: Your SABOOT ${planName} license has been revoked`);
  const rendered = renderEmailLayout({
    eyebrow: 'License Update',
    title: 'Your paid license has been revoked',
    previewText: `License revoked: ${params.reason}. Local Vault videos remain safe on your PC. Reply to support to appeal.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `Your SABOOT ${planName} license has been revoked and paid features are now paused on this key.`,
    callout: {
      tone: 'danger',
      title: 'Reason for revocation',
      body: params.reason
    },
    rows,
    stepsTitle: 'Think this is a mistake?',
    steps: [
      `Email ${SABOOT_SUPPORT_EMAIL} with your License ID and Razorpay Payment ID.`,
      `Our team reviews appeals during ${SABOOT_OPERATING_HOURS}.`,
      'If the payment issue is cleared, we will reinstate your license and send you a confirmation email.'
    ],
    cta: { label: 'Contact Support', url: `mailto:${SABOOT_SUPPORT_EMAIL}` },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 9. License reinstated (access restored, optional ES256 token) */
export function buildLicenseReinstatedEmail(params: {
  plan: string;
  seats: number;
  expiresAtIso?: string;
  jti?: string;
  token?: string;
  reinstatedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const seatLabel = formatSeatLabel(params.seats);
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Workstation Seats', value: seatLabel },
    { label: 'License Status', value: 'Active', highlight: true }
  ];
  if (params.expiresAtIso) {
    rows.push({ label: 'Valid Until', value: formatIstTimestamp(params.expiresAtIso), highlight: true });
  }
  if (params.reinstatedAt) {
    rows.push({ label: 'Reinstated At', value: formatIstTimestamp(params.reinstatedAt) });
  }
  if (params.jti) {
    rows.push({ label: 'License ID', value: params.jti, mono: true });
  }

  const subject = sanitizeHeaderLine(`Access restored: Your SABOOT ${planName} license is active`);
  const rendered = renderEmailLayout({
    eyebrow: 'Access Restored',
    title: `Your ${planName} license is active again`,
    previewText: `Your SABOOT ${planName} access has been reinstated for ${seatLabel}.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `We have reinstated your SABOOT ${planName} license. All paid tools for ${seatLabel} are ready to use.`,
    callout: {
      tone: 'success',
      title: 'License active',
      body: 'Your account review is complete and access has been restored.'
    },
    rows,
    codeBox: params.token
      ? { label: 'Active ES256 License Key', value: params.token }
      : undefined,
    stepsTitle: 'Restore on your PC',
    steps: params.token
      ? [
          `Open SABOOT (${SABOOT_APP_URL}) and go to Pricing & License.`,
          'Paste the ES256 License Key above into the activation field.',
          'Click "Activate License" to resume offline use immediately.'
        ]
      : [
          `Open SABOOT (${SABOOT_APP_URL}) while online and click refresh under Pricing & License.`,
          `Email ${SABOOT_SUPPORT_EMAIL} if your PC still shows Free Forever.`
        ],
    cta: { label: 'Open SABOOT App', url: SABOOT_APP_URL },
    includeVaultReassurance: true
  });

  return { subject, ...rendered };
}

/** 10. Device seat removed (self-serve or admin unbind confirmation) */
export function buildDeviceSeatRemovedEmail(params: {
  deviceLabel: string;
  removedBy: 'self' | 'admin';
  seatsUsed?: number;
  seatsTotal?: number;
  removedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const actorText = params.removedBy === 'admin' ? 'SABOOT Support' : 'Your account settings';
  const rows: DetailRow[] = [
    { label: 'Removed PC', value: params.deviceLabel || 'Packing PC' },
    { label: 'Removed By', value: actorText }
  ];
  if (typeof params.seatsUsed === 'number' && typeof params.seatsTotal === 'number') {
    rows.push({ label: 'Seats In Use', value: `${params.seatsUsed} of ${params.seatsTotal}` });
  }
  if (params.removedAt) {
    rows.push({ label: 'Removed At', value: formatIstTimestamp(params.removedAt) });
  }

  const subject = sanitizeHeaderLine(`Workstation seat freed: ${params.deviceLabel || 'Packing PC'} removed`);
  const rendered = renderEmailLayout({
    eyebrow: 'Seat Updated',
    title: 'A workstation seat is now free',
    previewText: `${params.deviceLabel || 'Packing PC'} was removed from your SABOOT license. You can activate another PC now.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `The PC "${params.deviceLabel || 'Packing PC'}" has been unbound from your SABOOT license, freeing up a seat for another workstation.`,
    rows,
    stepsTitle: 'Activate a replacement PC',
    steps: [
      `Open SABOOT (${SABOOT_APP_URL}) on the new workstation and go to Pricing & License.`,
      'Sign in with your account email or paste your ES256 license key.',
      `If you did not request this removal, email ${SABOOT_SUPPORT_EMAIL} right away.`
    ],
    cta: { label: 'Manage PC Seats', url: `${SABOOT_APP_URL}/#/pricing` },
    includeVaultReassurance: true
  });

  return { subject, ...rendered };
}

/** 11. Seat limit reached notification */
export function buildSeatLimitReachedEmail(params: {
  plan: string;
  seatsTotal: number;
  attemptedDeviceLabel?: string;
  detectedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Seat Limit', value: `${params.seatsTotal} of ${params.seatsTotal} used`, highlight: true }
  ];
  if (params.attemptedDeviceLabel) {
    rows.push({ label: 'New PC Attempted', value: params.attemptedDeviceLabel });
  }
  if (params.detectedAt) {
    rows.push({ label: 'Detected At', value: formatIstTimestamp(params.detectedAt) });
  }

  const subject = sanitizeHeaderLine(`All ${params.seatsTotal} SABOOT workstation seats are in use`);
  const rendered = renderEmailLayout({
    eyebrow: 'Seat Limit Reached',
    title: 'Remove an old PC to activate this workstation',
    previewText: `All ${params.seatsTotal} seats on ${planName} are active. Free up an unused PC from Pricing & License.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: `A new PC tried to activate your SABOOT ${planName} license, but all ${params.seatsTotal} workstation seats are already active.`,
    rows,
    stepsTitle: 'How to free up a seat',
    steps: [
      `Open ${SABOOT_APP_URL}/#/pricing and sign in with your account email.`,
      'Find an old or retired PC in your active device list and click Remove.',
      'Return to the new PC and click Activate again.'
    ],
    extraParagraphs: [
      `Need more packing tables at the same time? Upgrade to Warehouse 3-Table Pack for 3 simultaneous PC seats, or email ${SABOOT_SUPPORT_EMAIL} for help.`
    ],
    cta: { label: 'Manage Active PCs', url: `${SABOOT_APP_URL}/#/pricing` },
    includeVaultReassurance: true
  });

  return { subject, ...rendered };
}

/** 12. Manual license issued / support re-issue (Phase 1 fulfillment) */
export function buildManualLicenseIssuedEmail(params: {
  plan: string;
  seats: number;
  expiresAtIso: string;
  jti: string;
  token: string;
  referenceId?: string;
  amountPaise?: number;
  issuedAt?: string | number;
  note?: string;
  customerName?: string;
}): EmailTemplateOutput {
  const planName = getPlanDisplayName(params.plan);
  const seatLabel = formatSeatLabel(params.seats);
  const validUntilIst = formatIstTimestamp(params.expiresAtIso);
  const rows: DetailRow[] = [
    { label: 'Plan', value: planName },
    { label: 'Workstation Seats', value: seatLabel }
  ];
  if (typeof params.amountPaise === 'number' && Number.isInteger(params.amountPaise)) {
    rows.push({ label: 'Amount Recorded', value: formatInrFromPaise(params.amountPaise) });
  }
  if (params.referenceId) {
    rows.push({ label: 'Payment / Ticket Ref', value: params.referenceId, mono: true });
  }
  if (params.issuedAt) {
    rows.push({ label: 'Issued At', value: formatIstTimestamp(params.issuedAt) });
  }
  rows.push({ label: 'Valid Until', value: validUntilIst, highlight: true });
  rows.push({ label: 'License ID', value: params.jti, mono: true });

  const subject = sanitizeHeaderLine(`Your SABOOT ${planName} License Key (Manual Issue)`);
  const rendered = renderEmailLayout({
    eyebrow: 'License Issued',
    title: `Your ${planName} license key is ready`,
    previewText: `SABOOT Support issued your ${planName} ES256 license key (${seatLabel}). Valid until ${validUntilIst}.`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro: params.note
      ? params.note
      : `Our team has issued your SABOOT ${planName} offline license key. Use the steps below to activate it on your workstation.`,
    rows,
    codeBox: { label: 'ES256 License Key', value: params.token },
    stepsTitle: 'Activate in 3 steps',
    steps: [
      `Open SABOOT (${SABOOT_APP_URL}) and go to Pricing & License.`,
      'Paste the full ES256 License Key above into the activation box.',
      'Click "Activate License". Your plan unlocks offline on this PC immediately.'
    ],
    cta: { label: 'Open SABOOT App', url: SABOOT_APP_URL },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}

/** 13. Internal admin operational / security alert */
export function buildInternalAdminAlertEmail(params: {
  alertType: 'dispute_opened' | 'price_mismatch' | 'duplicate_utr' | 'abuse_flag' | string;
  severity: 'high' | 'medium' | 'low';
  summary: string;
  eventId?: string;
  paymentId?: string;
  licenseId?: string;
  details?: Record<string, string | number | boolean | null | undefined>;
  occurredAt?: string | number;
}): EmailTemplateOutput {
  const severityLabel = params.severity.toUpperCase();
  const occurredIst = formatIstTimestamp(params.occurredAt ?? Date.now());
  const rows: DetailRow[] = [
    { label: 'Alert Type', value: params.alertType },
    { label: 'Severity', value: severityLabel, highlight: params.severity === 'high' },
    { label: 'Occurred At', value: occurredIst }
  ];
  if (params.eventId) {
    rows.push({ label: 'Event ID', value: params.eventId, mono: true });
  }
  if (params.paymentId) {
    rows.push({ label: 'Razorpay Payment ID', value: params.paymentId, mono: true });
  }
  if (params.licenseId) {
    rows.push({ label: 'License ID', value: params.licenseId, mono: true });
  }
  for (const [k, v] of Object.entries(params.details ?? {})) {
    if (v === undefined || v === null || v === '') continue;
    rows.push({ label: k, value: String(v), mono: true });
  }

  const subject = sanitizeHeaderLine(
    `[SABOOT ALERT][${severityLabel}] ${params.alertType}${params.paymentId ? ` (${params.paymentId})` : ''}`
  );
  const rendered = renderEmailLayout({
    eyebrow: `Admin Alert · ${severityLabel}`,
    title: params.summary,
    previewText: `${severityLabel} alert: ${params.alertType}. Review in Supabase / Razorpay dashboard.`,
    intro:
      'An automated webhook or security check triggered an internal alert requiring operator review.',
    callout: {
      tone: params.severity === 'high' ? 'danger' : 'warning',
      title: `Action required (${params.alertType})`,
      body: params.summary
    },
    rows,
    stepsTitle: 'Recommended checks',
    steps: [
      'Inspect the matching row in cp_webhook_events and cp_license_audit_log.',
      'Cross-check the payment/dispute status inside the Razorpay Dashboard.',
      'Do not manually reinstate or revoke without recording an audit note.'
    ],
    isInternalAlert: true
  });

  return { subject, ...rendered };
}

/** 14. Support ticket auto-acknowledgement */
export function buildSupportAutoAckEmail(params: {
  ticketId?: string;
  topic?: string;
  receivedAt?: string | number;
  customerName?: string;
}): EmailTemplateOutput {
  const receivedIst = formatIstTimestamp(params.receivedAt ?? Date.now());
  const rows: DetailRow[] = [
    { label: 'Received At', value: receivedIst },
    { label: 'Response Target', value: 'Within 1 business day', highlight: true },
    { label: 'Support Hours', value: SABOOT_OPERATING_HOURS }
  ];
  if (params.ticketId) {
    rows.unshift({ label: 'Ticket ID', value: params.ticketId, mono: true });
  }
  if (params.topic) {
    rows.unshift({ label: 'Topic', value: params.topic });
  }

  const subject = sanitizeHeaderLine(
    params.ticketId
      ? `We received your SABOOT support request (${params.ticketId})`
      : 'We received your SABOOT support request'
  );
  const rendered = renderEmailLayout({
    eyebrow: 'Request Received',
    title: 'Thanks for contacting SABOOT Support',
    previewText: `We logged your message and reply within 1 business day (${SABOOT_OPERATING_HOURS}).`,
    greeting: params.customerName ? `Hi ${params.customerName},` : 'Hello,',
    intro:
      'We received your message and our team will reply within 1 business day during our operating hours.',
    rows,
    stepsTitle: 'Helpful while you wait',
    steps: [
      'If this is about a license key or seat move, keep your purchase email and Razorpay Payment ID handy.',
      `For refund timelines and eligibility, review ${SABOOT_REFUND_POLICY_URL}.`,
      `Never email customer phone numbers, shipping labels, or full packing videos unless our team specifically asks for a sample.`
    ],
    cta: { label: 'Open SABOOT App', url: SABOOT_APP_URL },
    includeVaultReassurance: true,
    includeRefundLink: true
  });

  return { subject, ...rendered };
}
