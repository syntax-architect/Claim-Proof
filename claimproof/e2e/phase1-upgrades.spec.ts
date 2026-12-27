import { expect, test } from '@playwright/test';
import { activateTestLicense } from './test-helpers';

test.describe('Phase 1 Competitive Upgrades', () => {
  test('Verify Proof page hashes a video locally and detects authentic vs tampered', async ({
    page
  }) => {
    await page.goto('/#/verify');
    await expect(page.getByText('Verify Proof Integrity')).toBeVisible();

    const videoBuffer = Buffer.from('saboot-e2e-authentic-video-payload');
    const crypto = await import('node:crypto');
    const expectedHash = crypto.createHash('sha256').update(videoBuffer).digest('hex');

    await page.getByTestId('verify-video-input').setInputFiles({
      name: 'AWB_E2E_Video.mp4',
      mimeType: 'video/mp4',
      buffer: videoBuffer
    });
    await page.locator('#expected-sha256').fill(expectedHash);
    await page.getByTestId('verify-run-btn').click();

    await expect(page.getByTestId('verify-result')).toContainText('Authentic & Unmodified');

    // Now test tampered hash detection
    await page.locator('#expected-sha256').fill('0'.repeat(64));
    await page.getByTestId('verify-run-btn').click();
    await expect(page.getByTestId('verify-result')).toContainText('Mismatch');
  });

  test('Command Barcodes Sheet opens from AWB Recorder toolbar', async ({ page }) => {
    await activateTestLicense(page, 'starter');
    await page.goto('/#/recorder');
    const btn = page.getByTestId('open-command-sheet-btn');
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(page.getByTestId('command-barcodes-grid')).toBeVisible();
    await expect(page.getByText('CMD:FLAG:EMPTY')).toBeVisible();
  });
});
