import { test as base } from '@playwright/test';
import { SauceApp } from '../pages/saucedemo/sauce-app';

export const test = base.extend<{ app: SauceApp }>({
  app: async ({ page }, use) => {
    await use(new SauceApp(page));
  }
});

export { expect } from '@playwright/test';
