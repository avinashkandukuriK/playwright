import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import type { TestEnvironment } from '../types/execution';

type TraceMode = 'off' | 'on' | 'retain-on-failure' | 'on-first-retry';
type VideoMode = 'off' | 'on' | 'retain-on-failure' | 'on-first-retry';
type ScreenshotMode = 'off' | 'on' | 'only-on-failure';

if (existsSync('.env')) {
  loadEnvFile('.env');
}

function readString(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

function readNumber(key: string, fallback: number, minimum = 1): number {
  const value = Number(process.env[key]);
  return process.env[key]?.trim() && Number.isSafeInteger(value) && value >= minimum ? value : fallback;
}

function readBoolean(key: string, fallback: boolean): boolean {
  const value = process.env[key];

  if (value === undefined) {
    return fallback;
  }

  return ['true', '1', 'yes'].includes(value.toLowerCase());
}

function readEnvironment(): TestEnvironment {
  const value = readString('TEST_ENV', 'qa').toLowerCase();

  if (['qa', 'uat', 'stage', 'prod'].includes(value)) {
    return value as TestEnvironment;
  }

  return 'qa';
}

export const env = {
  environment: readEnvironment(),
  urls: {
    baseUrl: readString('BASE_URL', 'https://www.saucedemo.com'),
    apiBaseUrl: readString('API_BASE_URL', 'https://www.saucedemo.com')
  },
  credentials: {
    username: readString('TEST_USERNAME', 'standard_user'),
    password: readString('TEST_PASSWORD', 'secret_sauce')
  },
  execution: {
    headless: readBoolean('HEADLESS', true),
    workers: readNumber('WORKERS', 2),
    retries: readNumber('RETRIES', 1, 0),
    executionId: readString('PORTAL_EXECUTION_ID', 'local-dev')
  },
  artifacts: {
    trace: readString('TRACE_MODE', 'retain-on-failure') as TraceMode,
    video: readString('VIDEO_MODE', 'retain-on-failure') as VideoMode,
    screenshot: readString('SCREENSHOT_MODE', 'only-on-failure') as ScreenshotMode,
    portalEventsFile: readString('PORTAL_REPORTER_OUTPUT', 'artifacts/realtime/events.jsonl')
  },
  timeouts: {
    test: readNumber('TEST_TIMEOUT_MS', 30_000),
    expect: readNumber('EXPECT_TIMEOUT_MS', 5_000),
    action: readNumber('ACTION_TIMEOUT_MS', 10_000),
    navigation: readNumber('NAVIGATION_TIMEOUT_MS', 30_000)
  }
};
