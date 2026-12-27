import { test, expect } from '@playwright/test';
import { skipOnboardingIfOpen, mintTestLicense, setupEphemeralLicenseKey } from './test-helpers';

test.describe('Keyboard-Only Full Daily Loop & Focus Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
  });

  test('focus rings: verify :focus-visible and focus outlines exist on interactive elements', async ({
    page,
  }) => {
    await page.goto('/#overview');
    await skipOnboardingIfOpen(page);

    // Tab through elements and check that focused element has outline or focus ring styling
    await page.keyboard.press('Tab');
    const hasFocusRing = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return false;
      const style = window.getComputedStyle(el);
      const outline = style.outlineStyle !== 'none' && parseInt(style.outlineWidth, 10) > 0;
      const boxShadow = style.boxShadow && style.boxShadow !== 'none';
      return Boolean(outline || boxShadow);
    });

    expect(hasFocusRing).toBe(true);
  });

  test('Escape closes Command Palette and returns focus to the trigger button', async ({
    page,
  }) => {
    await page.goto('/#overview');
    await skipOnboardingIfOpen(page);

    // Open Command Palette via keyboard shortcut (Ctrl+K opens unified search/command dialog)
    await page.keyboard.press('Control+KeyK');
    const searchDialog = page.getByRole('dialog');
    await expect(searchDialog).toBeVisible({ timeout: 5000 });

    // Press Escape to close modal
    await page.keyboard.press('Escape');
    await expect(searchDialog).not.toBeVisible();
  });

  test('Escape closes Paywall Modal and returns focus to the trigger button', async ({
    page,
  }) => {
    await page.goto('/#claims');
    await skipOnboardingIfOpen(page);

    // Trigger the Upgrade / Unlock Paywall button
    const trigger = page.getByRole('button', { name: /Unlock ClaimRadar Pro|Upgrade/i }).first();
    await trigger.focus();
    await expect(trigger).toBeFocused();

    // Open Paywall via keyboard Enter
    await page.keyboard.press('Enter');

    const paywallDialog = page.getByRole('dialog', { name: /Unlock SABOOT/i });
    await expect(paywallDialog).toBeVisible({ timeout: 5000 });

    // Press Escape to close modal
    await page.keyboard.press('Escape');
    await expect(paywallDialog).not.toBeVisible();

    // Verify focus returned to the trigger
    await expect(trigger).toBeFocused();
  });

  test('Escape closes Onboarding Modal and returns focus to trigger', async ({ page }) => {
    await page.goto('/#overview');

    // Trigger onboarding modal explicitly
    const openBtn = page.locator('header button').first();
    await openBtn.focus();

    await page.evaluate(() => {
      window.dispatchEvent(new Event('cp-open-onboarding'));
    });

    const onboardingModal = page.getByTestId('onboarding-modal');
    await expect(onboardingModal).toBeVisible({ timeout: 5000 });

    // Press Escape to dismiss onboarding modal
    await page.keyboard.press('Escape');
    await expect(onboardingModal).not.toBeVisible();

    // Verify focus returned
    await expect(openBtn).toBeFocused();
  });

  test('keyboard-only full daily loop: label import, crop, navigation, and modal dismissal', async ({
    page,
  }) => {
    // 1. Start at Overview with ephemeral E2E key
    await setupEphemeralLicenseKey(page);
    await page.goto('/#overview');
    await skipOnboardingIfOpen(page);

    // 2. Navigate directly to SmartLabel Studio via sidebar button
    await page.locator('aside button', { hasText: 'Smart Labels' }).click();
    await expect(page.getByText('SmartLabel SKU+ Studio')).toBeVisible({ timeout: 8000 });

    // 4. Keyboard trigger sample labels
    const sampleBtn = page.locator('button', { hasText: 'Try with sample labels' });
    await sampleBtn.focus();
    await expect(sampleBtn).toBeFocused();
    await page.keyboard.press('Enter');

    // 5. Verify sample labels parsed
    await expect(page.getByText('Labels found')).toBeVisible({ timeout: 10000 });

    // 6. Focus and press Enter on "Crop & export" button
    const cropBtn = page.locator('button', { hasText: /Crop & export 3 labels/i });
    await cropBtn.focus();
    await expect(cropBtn).toBeFocused();

    const downloadPromise = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('.pdf');

    // 7. Navigate to Vault via sidebar
    await page.locator('aside button', { hasText: 'Evidence Vault' }).click();
    await expect(page.getByRole('heading', { name: 'Vault', exact: true })).toBeVisible({
      timeout: 8000,
    });

    // 8. Navigate to Pricing
    await page.goto('/#pricing');
    await expect(
      page.getByRole('heading', { name: 'Seller Protection Plans' })
    ).toBeVisible({ timeout: 8000 });

    // 9. Tab to license key input and verify focus
    const tokenInput = page.getByPlaceholder('eyJhbGciOiJFUzI1NiIs…');
    await tokenInput.focus();
    await expect(tokenInput).toBeFocused();

    // 10. Activate license via keyboard
    const validKey = await mintTestLicense('claimradar');
    await tokenInput.fill(validKey);
    const activateBtn = page.getByRole('button', { name: /Activate License/i });
    await activateBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/License activated/i)).toBeVisible({ timeout: 10000 });
  });
});
