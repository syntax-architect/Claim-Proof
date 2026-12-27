import { expect, test } from '@playwright/test';
import { activateTestLicense } from './test-helpers';

test.describe('Phase 4 Unreachable Lead Sprint', () => {
  test('Recorder opens Cancel Watchlist and 6-Angle Proof modals and toggles voice callouts', async ({
    page
  }) => {
    await activateTestLicense(page, 'claimradar');
    await page.goto('/#/recorder');
    await expect(page.getByTestId('voice-callout-toggle')).toBeVisible();
    await page.getByTestId('voice-callout-toggle').click();
    await expect(page.getByTestId('voice-callout-toggle')).toContainText('Voice Off');

    await page.getByTestId('open-cancel-watch-btn').click();
    await page.getByTestId('cancel-watch-input').fill('HOLD-AWB-991');
    await page.getByTestId('cancel-watch-add-btn').click();
    await expect(page.getByText('HOLD-AWB-991')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByTestId('open-six-angle-btn').click();
    await expect(page.getByTestId('six-angle-grid')).toBeVisible();
  });

  test('Money page displays SKU COGS P&L and Volumetric Overcharge Guard', async ({ page }) => {
    await activateTestLicense(page, 'claimradar');
    await page.goto('/#/money');
    await expect(page.getByTestId('sku-pnl-panel')).toBeVisible();
    await expect(page.getByTestId('volumetric-panel')).toBeVisible();
    await expect(page.getByTestId('volumetric-panel')).toContainText('UNVERIFIED');
  });

  test('Vault page exposes Excel-ready Session Audit CSV export', async ({ page }) => {
    await page.goto('/#/vault');
    await expect(page.getByTestId('export-session-csv-btn')).toBeVisible();
  });
});
