import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { targets, validateConfig } from './configSchema';

function readFile(file: string) {
  return existsSync(file) ? parse(readFileSync(file)) : {};
}
const overrides = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== '' && value !== undefined)
);
const legacy = readFile('.env');
const name = targets.parse((overrides.TEST_ENV ?? legacy.TEST_ENV ?? 'qa').toLowerCase());
const config = validateConfig({
  ...legacy,
  ...readFile('environments/.env.' + name),
  ...overrides,
  TEST_ENV: name
});
export const reportRoot = process.env.TESTMATE_ARTIFACTS || process.env.TESTMATE_REPORT_DIR || 'reports';
export const env = {
  environment: config.TEST_ENV,
  // Without a target, API tests use the local stand-in that global setup starts.
  urls: { baseUrl: config.BASE_URL, apiBaseUrl: (config.API_BASE_URL ?? process.env.DEMO_URL)! },
  // SauceDemo publishes this practice account on the sign-in page.
  credentials: {
    username: config.TEST_USERNAME ?? 'standard_user',
    password: config.TEST_PASSWORD ?? 'secret_sauce'
  },
  execution: {
    headless: config.HEADLESS === 'true',
    workers: config.WORKERS,
    retries: config.RETRIES,
    executionId: process.env.PORTAL_EXECUTION_ID || 'local-dev'
  },
  artifacts: {
    trace: config.TRACE_MODE,
    video: config.VIDEO_MODE,
    screenshot: config.SCREENSHOT_MODE,
    portalEventsFile: process.env.PORTAL_REPORTER_OUTPUT || reportRoot + '/realtime/events.jsonl'
  },
  timeouts: {
    test: config.TEST_TIMEOUT_MS,
    expect: config.EXPECT_TIMEOUT_MS,
    action: config.ACTION_TIMEOUT_MS,
    navigation: config.NAVIGATION_TIMEOUT_MS
  }
};
