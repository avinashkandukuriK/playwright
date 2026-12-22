import { test, expect } from '../../../src/fixtures/ui.fixture';
import * as allure from 'allure-js-commons';

test('UI-003 displays catalog count', { tag: ['@local', '@ui', '@regression'] }, async ({ page }) => {
  await allure.feature('Catalog');
  await allure.story('View products');
  await page.goto(process.env.DEMO_URL!);
  await page.getByRole('button', { name: 'Load catalog' }).click();
  await expect(page.getByRole('status')).toHaveText('2 items');
});
