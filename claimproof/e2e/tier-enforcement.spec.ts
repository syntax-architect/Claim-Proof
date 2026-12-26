import { expect, test } from '@playwright/test';

test.describe('Tier Enforcement & Progressive Disclosure', () => {
  test('Free user sees FeatureGate upgrade cards on Money and Vault paid sections', async ({
    page
  }) => {
    await page.goto('/#/money');
    await expect(page.getByTestId('feature-gate-settlementReconciliation')).toBeVisible();
    await expect(page.getByTestId('feature-gate-skuCogsPnl')).toBeVisible();

    await page.goto('/#/vault');
    await expect(page.getByTestId('feature-gate-operatorProfiles')).toBeVisible();
    await expect(page.getByTestId('feature-gate-returnRestockQueue')).toBeVisible();
  });

  test('Sidebar defaults to Essentials mode with collapsible Advanced Warehouse Tools', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/overview');

    await expect(page.getByTestId('sidebar-workspace-mode')).toBeVisible();
    await expect(page.getByTestId('sidebar-advanced-toggle')).toBeVisible();
  });
});
