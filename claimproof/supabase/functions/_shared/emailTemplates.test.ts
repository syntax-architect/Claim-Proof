import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  PLAN_DISPLAY_NAMES,
  SABOOT_APP_URL,
  SABOOT_OPERATING_HOURS,
  SABOOT_OPERATING_LOCATION,
  SABOOT_REFUND_POLICY_URL,
  SABOOT_SUPPORT_EMAIL,
  SUBSCRIPTION_GRACE_PERIOD_DAYS,
  buildDeviceSeatRemovedEmail,
  buildExpiryReminderEmail,
  buildInternalAdminAlertEmail,
  buildLicenseDeliveryEmail,
  buildLicenseReinstatedEmail,
  buildLicenseRevokedEmail,
  buildManualLicenseIssuedEmail,
  buildPaymentFailedGraceEmail,
  buildPlanUpgradeEmail,
  buildRefundProcessedEmail,
  buildSeatLimitReachedEmail,
  buildSubscriptionCancelledEmail,
  buildSubscriptionRenewalEmail,
  buildSupportAutoAckEmail,
  escapeHtml,
  formatInrFromPaise,
  formatIstTimestamp,
  sendEmailViaResend,
  type EmailTemplateOutput
} from './emailTemplates.ts';

const XSS_PROBE = '<script>alert("xss")</script>';
const FIXED_ISO = '2027-01-26T00:00:00.000Z';
const FIXED_UNIX_SEC = 1775100000;
const FIXED_UNIX_MS = 1775100000000;

const FORBIDDEN_AI_TELLS = [
  /i hope this email finds you well/i,
  /unlock the power of/i,
  /it's not .+?, it's /i,
  /no .+?, no .+?, no /i,
  /^re:/i
];

const FORBIDDEN_PLACEHOLDERS = [/\{\{/, /\bTODO\b/i, /\bPLACEHOLDER\b/i, /example\.com/i];
const FORBIDDEN_GST_CLAIMS = [/\bGSTIN\b/i, /18%\s*GST/i, /\bITC\b/i, /GST invoice/i];
const PHONE_NUMBER_RE = /(\+91[\s-]?\d{5}|\b[6-9]\d{9}\b)/;

function assertValidTemplate(name: string, email: EmailTemplateOutput, opts?: { expectIst?: boolean; expectVault?: boolean }) {
  expect(email.subject.trim().length, `${name}: subject empty`).toBeGreaterThan(0);
  expect(email.previewText.trim().length, `${name}: previewText empty`).toBeGreaterThan(0);
  expect(email.html.trim().length, `${name}: html empty`).toBeGreaterThan(0);
  expect(email.text.trim().length, `${name}: text empty`).toBeGreaterThan(0);

  // No em dashes in subject or preview text
  expect(email.subject, `${name}: em dash in subject`).not.toContain('—');
  expect(email.previewText, `${name}: em dash in previewText`).not.toContain('—');

  // No raw CRLF header injection
  expect(email.subject, `${name}: newline in subject`).not.toMatch(/[\r\n]/);

  // No forbidden AI-tell phrases
  for (const re of FORBIDDEN_AI_TELLS) {
    expect(email.subject, `${name}: AI tell in subject`).not.toMatch(re);
    expect(email.previewText, `${name}: AI tell in previewText`).not.toMatch(re);
    expect(email.text, `${name}: AI tell in text`).not.toMatch(re);
  }

  // No placeholders, WhatsApp phone numbers, or GST/ITC claims
  const combined = `${email.subject}\n${email.previewText}\n${email.text}\n${email.html}`;
  for (const re of FORBIDDEN_PLACEHOLDERS) {
    expect(combined, `${name}: placeholder found`).not.toMatch(re);
  }
  for (const re of FORBIDDEN_GST_CLAIMS) {
    expect(combined, `${name}: GST claim found`).not.toMatch(re);
  }
  expect(combined, `${name}: hardcoded phone number found`).not.toMatch(PHONE_NUMBER_RE);

  // Responsive Obsidian & Champagne palette present
  expect(email.html).toContain('#0B0C0E');
  expect(email.html).toContain('#14161A');
  expect(email.html).toContain('#E3C896');
  expect(email.html).toContain('#F2EFE8');
  expect(email.html).toContain('#9DA3AE');

  // Zero raw XSS probe in HTML
  expect(email.html).not.toContain(XSS_PROBE);

  if (opts?.expectIst) {
    expect(email.text, `${name}: missing IST in text`).toContain('IST');
    expect(email.html, `${name}: missing IST in html`).toContain('IST');
  }
  if (opts?.expectVault) {
    expect(email.text.toLowerCase(), `${name}: missing Vault reassurance`).toContain('vault');
    expect(email.html.toLowerCase(), `${name}: missing Vault reassurance in html`).toContain('vault');
  }
}

describe('emailTemplates — shared helpers & verified constants', () => {
  it('matches canonical plan display names', () => {
    expect(PLAN_DISPLAY_NAMES.starter).toBe('Starter Station');
    expect(PLAN_DISPLAY_NAMES.claimradar).toBe('ClaimRadar Pro');
    expect(PLAN_DISPLAY_NAMES.warehouse).toBe('Warehouse 3-Table Pack');
    expect(SUBSCRIPTION_GRACE_PERIOD_DAYS).toBe(3);
  });

  it('escapes HTML special characters strictly', () => {
    expect(escapeHtml(`<script>alert("x&y")</script> 'test'`)).toBe(
      '&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt; &#39;test&#39;'
    );
  });

  it('formats integer paise in ₹ with Indian (en-IN) grouping', () => {
    expect(formatInrFromPaise(34900)).toBe('₹349');
    expect(formatInrFromPaise(119900)).toBe('₹1,199');
    expect(formatInrFromPaise(449900)).toBe('₹4,499');
    expect(formatInrFromPaise(899900)).toBe('₹8,999');
    expect(formatInrFromPaise(12345600)).toBe('₹1,23,456');
    expect(formatInrFromPaise(12345)).toBe('₹123.45');
    expect(formatInrFromPaise(123.45)).toBe('₹0');
  });

  it('formats ISO strings, Unix seconds, and Unix ms in IST with explicit IST suffix', () => {
    expect(formatIstTimestamp(FIXED_ISO)).toBe('26-Jan-2027 05:30:00 IST');
    expect(formatIstTimestamp(FIXED_UNIX_SEC)).toBe(formatIstTimestamp(FIXED_UNIX_MS));
    expect(formatIstTimestamp(FIXED_UNIX_SEC)).toMatch(/^\d{2}-[A-Z][a-z]{2}-\d{4} \d{2}:\d{2}:\d{2} IST$/);
    expect(formatIstTimestamp(0)).toBe('—');
    expect(formatIstTimestamp('not-a-date')).toBe('—');
  });
});

describe('emailTemplates — all 14 transactional & lifecycle templates', () => {
  it('1. buildLicenseDeliveryEmail', () => {
    const email = buildLicenseDeliveryEmail({
      plan: 'warehouse',
      seats: 3,
      expiresAtIso: FIXED_ISO,
      jti: 'cp_jti_1',
      token: 'hdr.pay.sig',
      paymentId: 'pay_wh_001',
      amountPaise: 899900,
      interval: 'annual',
      purchasedAt: FIXED_UNIX_SEC,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildLicenseDeliveryEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('Warehouse 3-Table Pack');
    expect(email.text).toContain('3 PC workstations');
    expect(email.text).toContain('₹8,999');
    expect(email.text).toContain('pay_wh_001');
    expect(email.text).toContain('hdr.pay.sig');
    expect(email.text).toContain(SABOOT_REFUND_POLICY_URL);
    expect(email.text).toContain(SABOOT_SUPPORT_EMAIL);
    expect(email.text).toContain(SABOOT_OPERATING_HOURS);
    expect(email.text).toContain(SABOOT_OPERATING_LOCATION);
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('2. buildPlanUpgradeEmail', () => {
    const email = buildPlanUpgradeEmail({
      oldPlan: 'starter',
      newPlan: 'warehouse',
      newSeats: 3,
      expiresAtIso: FIXED_ISO,
      jti: 'cp_up_1',
      token: 'hdr.up.sig',
      paymentId: 'pay_up_1',
      amountPaise: 12345600,
      upgradedAt: FIXED_UNIX_MS,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildPlanUpgradeEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('Starter Station');
    expect(email.text).toContain('Warehouse 3-Table Pack');
    expect(email.text).toContain('₹1,23,456');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('3. buildSubscriptionRenewalEmail', () => {
    const email = buildSubscriptionRenewalEmail({
      plan: 'claimradar',
      seats: 1,
      validUntilIso: FIXED_ISO,
      jti: 'jti_ren_1',
      token: 'hdr.ren.sig',
      paymentId: 'pay_ren_1',
      amountPaise: 119900,
      interval: 'monthly',
      chargedAt: FIXED_UNIX_SEC,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildSubscriptionRenewalEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('ClaimRadar Pro');
    expect(email.text).toContain('₹1,199');
    expect(email.text).toContain('hdr.ren.sig');
    expect(email.text).toContain('26-Jan-2027 05:30:00 IST');
  });

  it('4. buildExpiryReminderEmail (7-day and 1-day)', () => {
    const sevenDay = buildExpiryReminderEmail({
      plan: 'starter',
      daysLeft: 7,
      expiresAtIso: FIXED_ISO,
      interval: 'monthly',
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildExpiryReminderEmail-7d', sevenDay, { expectIst: true, expectVault: true });
    expect(sevenDay.subject).toContain('in 7 days');

    const oneDay = buildExpiryReminderEmail({
      plan: 'claimradar',
      daysLeft: 1,
      expiresAtIso: FIXED_ISO,
      interval: 'annual'
    });
    assertValidTemplate('buildExpiryReminderEmail-1d', oneDay, { expectIst: true, expectVault: true });
    expect(oneDay.subject).toContain('in 1 day');
  });

  it('5. buildPaymentFailedGraceEmail', () => {
    const email = buildPaymentFailedGraceEmail({
      plan: 'claimradar',
      graceDays: 3,
      graceEndsAtIso: FIXED_ISO,
      paymentId: 'pay_fail_1',
      failureReason: `Declined ${XSS_PROBE}`
    });
    assertValidTemplate('buildPaymentFailedGraceEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('3-day grace period');
    expect(email.text).toContain('pay_fail_1');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('6. buildSubscriptionCancelledEmail', () => {
    const email = buildSubscriptionCancelledEmail({
      plan: 'warehouse',
      accessUntilIso: FIXED_ISO,
      cancelledAt: FIXED_UNIX_SEC,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildSubscriptionCancelledEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('Warehouse 3-Table Pack');
    expect(email.text).toContain('Free Forever');
  });

  it('7. buildRefundProcessedEmail', () => {
    const email = buildRefundProcessedEmail({
      plan: 'warehouse',
      amountPaise: 899900,
      paymentId: 'pay_rf_1',
      refundId: 'rfnd_001',
      processedAt: FIXED_UNIX_SEC,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildRefundProcessedEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('5–7 business days');
    expect(email.text).toContain('₹8,999');
    expect(email.text).toContain('Free Forever');
    expect(email.text).toContain(SABOOT_REFUND_POLICY_URL);
  });

  it('8. buildLicenseRevokedEmail', () => {
    const email = buildLicenseRevokedEmail({
      plan: 'claimradar',
      jti: 'jti_rev_1',
      paymentId: 'pay_rev_1',
      reason: `Chargeback lost ${XSS_PROBE}`,
      revokedAt: FIXED_UNIX_SEC
    });
    assertValidTemplate('buildLicenseRevokedEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain(SABOOT_SUPPORT_EMAIL);
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('9. buildLicenseReinstatedEmail (with and without token)', () => {
    const withToken = buildLicenseReinstatedEmail({
      plan: 'claimradar',
      seats: 1,
      expiresAtIso: FIXED_ISO,
      jti: 'jti_re_1',
      token: 'hdr.re.sig',
      reinstatedAt: FIXED_UNIX_SEC
    });
    assertValidTemplate('buildLicenseReinstatedEmail-with-token', withToken, { expectIst: true, expectVault: true });
    expect(withToken.text).toContain('hdr.re.sig');

    const withoutToken = buildLicenseReinstatedEmail({
      plan: 'starter',
      seats: 1,
      reinstatedAt: FIXED_UNIX_SEC
    });
    assertValidTemplate('buildLicenseReinstatedEmail-no-token', withoutToken, { expectIst: true, expectVault: true });
    expect(withoutToken.text).toContain(SABOOT_APP_URL);
  });

  it('10. buildDeviceSeatRemovedEmail', () => {
    const email = buildDeviceSeatRemovedEmail({
      deviceLabel: `Table 2 ${XSS_PROBE}`,
      removedBy: 'self',
      seatsUsed: 2,
      seatsTotal: 3,
      removedAt: FIXED_UNIX_SEC
    });
    assertValidTemplate('buildDeviceSeatRemovedEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('2 of 3');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('11. buildSeatLimitReachedEmail', () => {
    const email = buildSeatLimitReachedEmail({
      plan: 'warehouse',
      seatsTotal: 3,
      attemptedDeviceLabel: `Table 4 ${XSS_PROBE}`,
      detectedAt: FIXED_UNIX_SEC
    });
    assertValidTemplate('buildSeatLimitReachedEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('3 of 3 used');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('12. buildManualLicenseIssuedEmail', () => {
    const email = buildManualLicenseIssuedEmail({
      plan: 'starter',
      seats: 1,
      expiresAtIso: FIXED_ISO,
      jti: 'cp_manual_1',
      token: 'hdr.man.sig',
      referenceId: 'UPI-REF-123',
      amountPaise: 34900,
      issuedAt: FIXED_UNIX_SEC,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildManualLicenseIssuedEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('₹349');
    expect(email.text).toContain('UPI-REF-123');
    expect(email.text).toContain('hdr.man.sig');
  });

  it('13. buildInternalAdminAlertEmail', () => {
    const email = buildInternalAdminAlertEmail({
      alertType: 'duplicate_utr',
      severity: 'high',
      summary: `Duplicate UTR detected ${XSS_PROBE}`,
      eventId: 'evt_123',
      paymentId: 'pay_dup_1',
      licenseId: 'lic_123',
      details: { utr: 'UTR999', note: XSS_PROBE },
      occurredAt: FIXED_UNIX_SEC
    });
    assertValidTemplate('buildInternalAdminAlertEmail', email, { expectIst: true });
    expect(email.subject).toContain('HIGH');
    expect(email.subject).toContain('duplicate_utr');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });

  it('14. buildSupportAutoAckEmail', () => {
    const email = buildSupportAutoAckEmail({
      ticketId: 'TKT-404',
      topic: `Scanner setup ${XSS_PROBE}`,
      receivedAt: FIXED_UNIX_SEC,
      customerName: XSS_PROBE
    });
    assertValidTemplate('buildSupportAutoAckEmail', email, { expectIst: true, expectVault: true });
    expect(email.text).toContain('TKT-404');
    expect(email.text).toContain('1 business day');
    expect(email.text).toContain(SABOOT_OPERATING_HOURS);
    expect(email.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });
});

describe('sendEmailViaResend', () => {
  it('sends email and handles success, HTTP errors, network errors, and redaction', async () => {
    const okRes = await sendEmailViaResend({
      apiKey: 're_live_secret',
      fromEmail: 'licenses@saboot.in',
      to: 'seller@saboot.in',
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi',
      fetchImpl: async () => new Response(JSON.stringify({ id: 'msg_001' }), { status: 200 })
    });
    expect(okRes).toEqual({ ok: true, id: 'msg_001' });

    const missingTo = await sendEmailViaResend({
      apiKey: 're_live_secret',
      to: '   ',
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi'
    });
    expect(missingTo.ok).toBe(false);

    const errRes = await sendEmailViaResend({
      apiKey: 're_secret_abc',
      to: ['a@saboot.in'],
      subject: 'Test',
      html: '<p>Test</p>',
      text: 'Test',
      redactValues: ['jwt.secret.token'],
      fetchImpl: async () =>
        new Response('failed re_secret_abc jwt.secret.token', { status: 500 })
    });
    expect(errRes.ok).toBe(false);
    expect(errRes.error).not.toContain('re_secret_abc');
    expect(errRes.error).not.toContain('jwt.secret.token');
    expect(errRes.error).toContain('[REDACTED]');

    const throwRes = await sendEmailViaResend({
      apiKey: 're_secret_net',
      to: 'a@saboot.in',
      subject: 'Test',
      html: '<p>Test</p>',
      text: 'Test',
      fetchImpl: async () => {
        throw new Error('timeout re_secret_net');
      }
    });
    expect(throwRes.ok).toBe(false);
    expect(throwRes.error).not.toContain('re_secret_net');
    expect(throwRes.error).toContain('[REDACTED]');
  });
});

describe('Supabase Auth 6-digit OTP template (magic-link-otp.html)', () => {
  it('uses {{ .Token }} only, Obsidian & Champagne theme, local Vault note, and verified footer', () => {
    const cwdPath = resolve(process.cwd(), 'supabase/templates/magic-link-otp.html');
    const tplPath = cwdPath;
    const html = readFileSync(tplPath, 'utf8');

    expect(html).toContain('{{ .Token }}');
    expect(html).not.toContain('{{ .ConfirmationURL }}');
    expect(html).toContain('#0B0C0E');
    expect(html).toContain('#14161A');
    expect(html).toContain('#E3C896');
    expect(html).toContain('#F2EFE8');
    expect(html).toContain('#9DA3AE');
    expect(html).toContain(SABOOT_SUPPORT_EMAIL);
    expect(html).toContain(SABOOT_OPERATING_HOURS);
    expect(html).toContain(SABOOT_OPERATING_LOCATION);
    expect(html.toLowerCase()).toContain('vault');
    expect(html).not.toMatch(PHONE_NUMBER_RE);
    for (const re of FORBIDDEN_GST_CLAIMS) {
      expect(html).not.toMatch(re);
    }
  });
});
