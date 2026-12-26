import { test, expect } from '@playwright/test';

test.describe('Local Storage Protection & Vault Safety', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
  });

  test('displays real storage health card in Vault and Settings', async ({ page }) => {
    await page.goto('/#vault');
    const vaultCard = page.locator('[data-testid="storage-protection-card"]');
    await expect(vaultCard).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="storage-status-badge"]')).toBeVisible();

    await page.goto('/#settings');
    const settingsCard = page.locator('[data-testid="storage-protection-card"]');
    await expect(settingsCard).toBeVisible({ timeout: 10000 });
  });
});
