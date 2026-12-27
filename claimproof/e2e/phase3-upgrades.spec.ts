import { expect, test } from '@playwright/test';
import { activateTestLicense } from './test-helpers';

test.describe('Phase 3 Seller Command Center', () => {
  test('Money page renders Command Center tabs and audits settlement CSV locally', async ({
    page
  }) => {
    await activateTestLicense(page, 'claimradar');
    await page.goto('/#/money');
    await expect(page.getByTestId('command-center-panel')).toBeVisible();

    const csv = Buffer.from(
      ['AWB,Order ID,Status,Net Payout', 'AWB_NEG_TEST,ORD-1,Penalty,-250'].join('\n')
    );
    await page.getByTestId('settlement-csv-input').setInputFiles({
      name: 'settlement.csv',
      mimeType: 'text/csv',
      buffer: csv
    });

    await expect(page.getByTestId('settlement-summary')).toContainText('AWB_NEG_TEST');
    await page.getByTestId('command-center-panel').getByRole('button', { name: 'Risk Analytics' }).click();
    await expect(page.getByTestId('risk-analytics-grid')).toBeVisible();
  });
});
