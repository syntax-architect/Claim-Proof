import { describe, expect, it } from 'vitest';
import { buildProblemReportText, scrubSensitiveText } from '../lib/diagnostics';

describe('Privacy-Safe Problem Report (Rule 4)', () => {
  it('scrubs AWBs, order IDs, SKUs, emails, phones, JWTs, and file paths', () => {
    const raw = [
      'Failed saving C:\\Users\\Ramesh\\SABOOT_Vault\\AWB9876543210.mp4',
      'for order 404-1234567-8901234 SKU-KURTI-RED-XL',
      'buyer ramesh@example.com +91 9900112233',
      'token eyJhbGciOiJFUzI1NiJ9.eyJwbGFuIjoiZnJlZSJ9.abcdef123456',
      'posix /home/seller/labels/batch.pdf'
    ].join(' ');

    const scrubbed = scrubSensitiveText(raw);

    expect(scrubbed).not.toContain('Ramesh');
    expect(scrubbed).not.toContain('AWB9876543210');
    expect(scrubbed).not.toContain('404-1234567-8901234');
    expect(scrubbed).not.toContain('SKU-KURTI-RED-XL');
    expect(scrubbed).not.toContain('ramesh@example.com');
    expect(scrubbed).not.toContain('9900112233');
    expect(scrubbed).not.toContain('eyJhbGci');
    expect(scrubbed).not.toContain('/home/seller');
    expect(scrubbed).toContain('[PATH_REDACTED]');
    expect(scrubbed).toContain('[ORDER_REDACTED]');
    expect(scrubbed).toContain('[EMAIL_REDACTED]');
    expect(scrubbed).toContain('[TOKEN_REDACTED]');
  });

  it('builds a minimal plain-text preview with IST timestamp and scrubbed last error', async () => {
    const text = await buildProblemReportText({
      cameraMode: 'live',
      lastError: 'Camera disconnected at C:\\Users\\Seller\\clip.mp4 for AWB1234567890'
    });

    expect(text).toContain('SABOOT Problem Report');
    expect(text).toContain('App Version: 1.0.0');
    expect(text).toContain('IST');
    expect(text).toContain('Browser / OS:');
    expect(text).toContain('Vault Status:');
    expect(text).toContain('Camera Mode: live');
    expect(text).toContain('Last Error:');
    expect(text).not.toContain('C:\\Users\\Seller');
    expect(text).not.toContain('AWB1234567890');
    expect(text).toContain('[PATH_REDACTED]');
    expect(text).toContain('[ID_REDACTED]');
  });

  it('scrubs formatted phone numbers, bearer tokens, API key prefixes, and cameraMode', async () => {
    const raw =
      'Call +91 98765 43210 or 98765-43210 with Bearer abc.def.ghi key rzp_live_1234567890 path /root/secret.mp4';
    const scrubbed = scrubSensitiveText(raw);
    expect(scrubbed).not.toContain('98765');
    expect(scrubbed).not.toContain('abc.def.ghi');
    expect(scrubbed).not.toContain('rzp_live_');
    expect(scrubbed).not.toContain('/root/secret');
    expect(scrubbed).toContain('[NUMBER_REDACTED]');
    expect(scrubbed).toContain('[KEY_REDACTED]');
    expect(scrubbed).toContain('[PATH_REDACTED]');

    const report = await buildProblemReportText({ cameraMode: 'usb-AWB1234567890' });
    expect(report).not.toContain('AWB1234567890');
  });
});
