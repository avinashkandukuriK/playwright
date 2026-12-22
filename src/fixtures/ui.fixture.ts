import { test as base } from './baseTest';
import { SauceApp } from '../workflows/SauceApp';
import { observeNetwork } from '../reporting/NetworkEvidenceHelper';
import { env } from '../config/env';

export const test = base.extend<{ app: SauceApp; networkEvidence: void }>({
  networkEvidence: [
    async ({ context, evidence }, use) => {
      const origins = [env.urls.baseUrl, env.urls.apiBaseUrl, process.env.DEMO_URL!].map(
        (url) => new URL(url).origin
      );
      const stop = observeNetwork(context, evidence, origins);
      try {
        await use();
      } finally {
        await stop();
      }
    },
    { auto: true }
  ],
  app: async ({ page }, use) => {
    await use(new SauceApp(page));
  }
});
export { expect } from './baseTest';
