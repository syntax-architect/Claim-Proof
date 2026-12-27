import { expect, test } from '@playwright/test';

test.describe('Tier Enforcement & Progressive Disclosure', () => {
  test('Free user sees FeatureGate upgrade cards on Money and Vault paid sections', async ({
    page
  }) => {
    await page.goto('/#/money');
    await expect(page.getByTestId('feature-gate-moneyLedger')).toBeVisible();
    await expect(page.getByTestId('feature-gate-settlementReconciliation')).toBeVisible();
    await expect(page.getByTestId('feature-gate-skuCogsPnl')).toBeVisible();

    await page.goto('/#/vault');
    await expect(page.getByTestId('feature-gate-operatorProfiles')).toBeVisible();
    await expect(page.getByTestId('feature-gate-returnRestockQueue')).toBeVisible();
  });

  test('Clicking upgrade on a locked FeatureGate opens PaywallModal', async ({ page }) => {
    await page.goto('/#/money');
    await page
      .getByTestId('feature-gate-moneyLedger')
      .getByRole('button', { name: /ClaimRadar Pro/i })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('Payment return URL displays pending status modal and clears query params', async ({
    page
  }) => {
    await page.goto('/?payment=pending&payment_id=pay_E2E123#/pricing');
    await expect(page.getByTestId('payment-status-modal-payment_pending')).toBeVisible();
    await expect(page.getByText('pay_E2E123')).toBeVisible();
    await expect(page).not.toHaveURL(/payment=pending/);
  });

  test('Offline badge opens OfflineActionModal explaining offline-safe workflows', async ({
    page,
    context
  }) => {
    await page.goto('/#/overview');
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.getByTestId('topbar-offline-badge').click();
    await expect(page.getByTestId('offline-action-modal')).toBeVisible();
    await context.setOffline(false);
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
