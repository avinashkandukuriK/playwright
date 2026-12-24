import { test, expect } from '@playwright/test';
import { validateConfig } from '../../src/config/configSchema';

test('FW-004 validates environment, limits and credentials', () => {
  for (const name of ['dev', 'qa', 'stage']) expect(validateConfig({ TEST_ENV: name }).TEST_ENV).toBe(name);
  expect(validateConfig({}).API_BASE_URL).toBeUndefined();
  for (const input of [
    { TEST_ENV: 'invalid' },
    { WORKERS: '0' },
    { ACTION_TIMEOUT_MS: '-1' },
    { API_BASE_URL: 'invalid' },
    { BASE_URL: 'https://example.test' },
    { TEST_PASSWORD: 'incomplete' }
  ])
    expect(() => validateConfig(input)).toThrow();
});
