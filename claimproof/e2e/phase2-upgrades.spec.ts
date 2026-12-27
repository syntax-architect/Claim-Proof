import { expect, test } from '@playwright/test';
import { activateTestLicense } from './test-helpers';

test.describe('Phase 2 Competitive Upgrades', () => {
  test('Recorder shows Evidence Capture Details panel (weight, security seal, item/IMEI scan)', async ({
    page
  }) => {
    await activateTestLicense(page, 'warehouse');
    await page.goto('/#/recorder');
    const panel = page.getByTestId('capture-details-panel');
    await expect(panel).toBeVisible();
    await page.getByTestId('capture-weight-input').fill('420');
    await page.getByTestId('capture-seal-input').fill('BAG-88412');
    await expect(page.getByTestId('capture-seal-input')).toHaveValue('BAG-88412');
  });

  test('Vault shows Operators & Shift KPIs panel and lets seller add a local operator', async ({
    page
  }) => {
    await activateTestLicense(page, 'warehouse');
    await page.goto('/#/vault');
    await expect(page.getByTestId('operator-kpi-panel')).toBeVisible();
    await page.getByPlaceholder('Packer / Supervisor name').fill('Anita');
    await page.getByPlaceholder('4-6 digit PIN').fill('4829');
    await page.getByTestId('operator-add-btn').click();
    await expect(page.getByText('1 profiles')).toBeVisible();
  });
});
