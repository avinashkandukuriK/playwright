import { defineConfig, devices } from '@playwright/test';
import { env, reportRoot } from './src/config/env';

const portal = !!process.env.TESTMATE_ARTIFACTS;
const browserSpecs = ['**/ui/**/*.spec.ts', '**/e2e/**/*.spec.ts'];
const noMedia = { trace: 'off', video: 'off', screenshot: 'off' } as const;

export default defineConfig({
  testDir: './tests',
  globalSetup: './src/setup/globalSetup.ts',
  timeout: env.timeouts.test,
  expect: { timeout: env.timeouts.expect },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: env.execution.retries,
  workers: env.execution.workers,
  outputDir: reportRoot + '/test-results',
  reporter: [
    ['list'],
    [
      'html',
      { outputFolder: reportRoot + (portal ? '/playwright-report' : '/playwright-html'), open: 'never' }
    ],
    ['json', { outputFile: reportRoot + (portal ? '/results/results.json' : '/json/results.json') }],
    ['junit', { outputFile: reportRoot + '/junit/results.xml' }],
    [
      'allure-playwright',
      {
        resultsDir: reportRoot + '/allure-results',
        detail: false,
        environmentInfo: {
          environment: env.environment,
          executionId: env.execution.executionId,
          node: process.version,
          platform: process.platform
        }
      }
    ],
    ['./src/reporters/portal-reporter.ts']
  ],
  use: {
    baseURL: env.urls.baseUrl,
    headless: env.execution.headless,
    screenshot: env.artifacts.screenshot,
    trace: env.artifacts.trace,
    video: env.artifacts.video,
    actionTimeout: env.timeouts.action,
    navigationTimeout: env.timeouts.navigation
  },
  projects: [
    { name: 'api', testDir: './tests/api', use: { baseURL: env.urls.apiBaseUrl, ...noMedia } },
    { name: 'framework', testDir: './tests/framework', use: noMedia },
    { name: 'chromium', testMatch: browserSpecs, use: devices['Desktop Chrome'] },
    { name: 'firefox', testMatch: browserSpecs, use: devices['Desktop Firefox'] },
    { name: 'webkit', testMatch: browserSpecs, use: devices['Desktop Safari'] },
    { name: 'mobile-chrome', testMatch: browserSpecs, use: devices['Pixel 7'] }
  ]
});
