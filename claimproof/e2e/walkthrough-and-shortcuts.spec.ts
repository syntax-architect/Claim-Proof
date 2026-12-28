import { test, expect } from '@playwright/test';

test.describe('Calm Walkthrough, Anytime Replay & Keyboard Shortcuts', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
  });

  test('first visit never blocks with a popup modal; user can launch & replay tour anytime', async ({
    page
  }) => {
    await page.goto('/');

    // No blocking fullscreen onboarding modal on initial load
    await expect(page.locator('[data-testid="onboarding-modal"]')).toBeHidden();

    // Calm inline banner is shown and dismissible
    const banner = page.locator('[data-testid="walkthrough-banner"]');
    await expect(banner).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid="walkthrough-banner-dismiss"]').click();
    await expect(banner).toBeHidden();

    // Anyone later can replay the walkthrough from the TopBar Help (?) menu
    await page.locator('[data-testid="topbar-help-button"]').click();
    await expect(page.locator('[data-testid="topbar-help-menu"]')).toBeVisible();
    await page.locator('[data-testid="help-menu-tour"]').click();

    const coachmark = page.locator('[data-testid="walkthrough-coachmark"]');
    await expect(coachmark).toBeVisible();
    await expect(coachmark).toContainText('Step 1 of 5');

    // Step through to the end
    await page.locator('[data-testid="walkthrough-next"]').click();
    await expect(coachmark).toContainText('Step 2 of 5');
    await expect(page).toHaveURL(/#\/labels/);

    await page.locator('[data-testid="walkthrough-next"]').click();
    await page.locator('[data-testid="walkthrough-next"]').click();
    await page.locator('[data-testid="walkthrough-next"]').click();
    await expect(coachmark).toContainText('Step 5 of 5');
    await page.locator('[data-testid="walkthrough-finish"]').click();
    await expect(coachmark).toBeHidden();

    // Re-open via Sidebar button anytime
    await page.locator('[data-testid="sidebar-walkthrough-button"]').click();
    await expect(coachmark).toBeVisible();
    await expect(coachmark).toContainText('Step 1 of 5');
    await page.keyboard.press('Escape');
    await expect(coachmark).toBeHidden();
  });

  test('keyboard shortcuts modal opens with ? and closes with Escape', async ({ page }) => {
    await page.goto('/');
    // Wait until the app shell is hydrated and global keydown listeners are registered
    await expect(page.locator('[data-testid="topbar-help-button"]')).toBeVisible({ timeout: 10000 });
    await page.keyboard.press('?');
    const modal = page.locator('[data-testid="keyboard-shortcuts-modal"]');
    await expect(modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
  });
});
