import { test, expect } from '../../../src/fixtures/ui.fixture';

// Opt-in only. This deliberate failure verifies retention of diagnostic artifacts.
if (process.env.TESTMATE_FAILURE_PROBE === '1') {
  test('FW-005 retains evidence on assertion failure', async ({ page }) => {
    await page.goto(process.env.DEMO_URL!);
    await page.getByRole('button', { name: 'Load catalog' }).click();
    await expect(page.getByRole('status')).toHaveText('2 items');
    expect('observed').toBe('intentional failure');
  });
}
