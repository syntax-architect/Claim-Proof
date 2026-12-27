import { expect, test } from '@playwright/test';
import { activateTestLicense } from './test-helpers';

test.describe('Phase 5 Uncontested Category Leader', () => {
  test('Vault page displays Restock Queue, SKU Bins, and High-RTO Pincode Watchlist', async ({
    page
  }) => {
    await activateTestLicense(page, 'warehouse');
    await page.goto('/#/vault');
    await expect(page.getByTestId('vault-ops-panel')).toBeVisible();
    await expect(page.getByTestId('export-restock-csv-btn')).toBeVisible();

    await page.getByTestId('rto-pin-input').fill('110001');
    await page.getByTestId('rto-pin-save-btn').click();
  });

  test('Money page exposes Weight Dispute Evidence PDF button', async ({ page }) => {
    await activateTestLicense(page, 'claimradar');
    await page.goto('/#/money');
    await expect(page.getByTestId('export-weight-dispute-btn')).toBeVisible();
  });
});
