import { z } from 'zod';

const endpoint = z
  .string()
  .url()
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
    );
  }, 'Use a plain HTTP(S) base URL without credentials');
const positive = z.coerce.number().int().positive();
export const targets = z.enum(['dev', 'qa', 'stage']);
const schema = z.object({
  TEST_ENV: targets.default('qa'),
  BASE_URL: endpoint.default('https://www.saucedemo.com'),
  API_BASE_URL: endpoint.default('https://testmate-portal.vercel.app'),
  TEST_USERNAME: z.string().trim().min(1).optional(),
  TEST_PASSWORD: z.string().min(1).optional(),
  HEADLESS: z.enum(['true', 'false']).default('true'),
  RETRIES: z.coerce.number().int().min(0).default(1),
  WORKERS: positive.max(32).default(2),
  TEST_TIMEOUT_MS: positive.default(30000),
  EXPECT_TIMEOUT_MS: positive.default(5000),
  ACTION_TIMEOUT_MS: positive.default(10000),
  NAVIGATION_TIMEOUT_MS: positive.default(30000),
  TRACE_MODE: z.enum(['off', 'on', 'retain-on-failure', 'on-first-retry']).default('retain-on-failure'),
  VIDEO_MODE: z.enum(['off', 'on', 'retain-on-failure', 'on-first-retry']).default('retain-on-failure'),
  SCREENSHOT_MODE: z.enum(['off', 'on', 'only-on-failure']).default('only-on-failure')
});

export function validateConfig(input: Record<string, string | undefined>) {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new Error(
      'Invalid settings: ' + result.error.issues.map((issue) => issue.path.join('.')).join(', ')
    );
  const config = result.data;
  const publicDemo = new URL(config.BASE_URL).origin === 'https://www.saucedemo.com';
  if (
    (!publicDemo || config.TEST_USERNAME || config.TEST_PASSWORD) &&
    (!config.TEST_USERNAME || !config.TEST_PASSWORD)
  )
    throw new Error('Set both TEST_USERNAME and TEST_PASSWORD for a custom target');
  return config;
}
