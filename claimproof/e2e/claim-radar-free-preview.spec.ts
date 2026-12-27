import { expect, test } from '@playwright/test';

test.describe('ClaimRadar Free Preview', () => {
  test('Free user can load sample dispute, view countdown, and open Prepare Claim & 1-Click Kit preflight', async ({
    page
  }) => {
    await page.goto('/#/claims');

    await expect(page.getByTestId('claimradar-free-preview-banner')).toBeVisible();
    await expect(page.getByTestId('load-sample-dispute-btn')).toBeVisible();

    await page.getByTestId('load-sample-dispute-btn').click();
    await expect(page.getByText('SAMPLE-MEESHO-0001').first()).toBeVisible();
    await expect(page.getByText(/left to file/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Prepare Claim/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /1-Click Kit/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByTestId('claim-preflight-panel')).toBeVisible();
  });
});
