import type { TestStep } from '@playwright/test/reporter';
import { test, expect } from '@playwright/test';
import {
  cleanText,
  errorLimit,
  errorSummary,
  failedStep,
  knownSecrets
} from '../../src/reporting/ErrorSummary';

const summary = (...messages: string[]) =>
  errorSummary({ errors: messages.map((message) => ({ message })) }, []);
const step = (title: string, category: string, failed: boolean, steps: TestStep[] = []) =>
  ({ title, category, steps, error: failed ? { message: 'failed' } : undefined }) as TestStep;

test('FW-007 removes private values from error messages', () => {
  const secrets = knownSecrets(['practice-login'], {
    APP_PASSWORD: 'blue-horse',
    TEAM: 'visible-team',
    PORT_TOKEN: 'a'
  });
  expect(secrets).toEqual(['practice-login', 'blue-horse']);
  const text = [
    'practice-login could not sign in with blue-horse for visible-team',
    'https://user:pass@example.test/pay?session=abc123',
    'Authorization: Bearer abcdef123456',
    '{"password": "green cow", "quantity": 2}',
    'token=abc123&page=4',
    'eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl',
    'person@example.test paid with 4111 1111 1111 1111',
    process.cwd() + '/tests/pay.spec.ts'
  ].join('\n');
  const clean = cleanText(text, secrets, 5000);
  for (const hidden of [
    'practice-login',
    'blue-horse',
    'user:pass',
    'abc123',
    'abcdef',
    'green cow',
    'eyJ',
    'person@',
    '4111'
  ])
    expect(clean).not.toContain(hidden);
  expect(clean).not.toContain(process.cwd());
  for (const kept of [
    'visible-team',
    'https://example.test/pay',
    '"quantity": 2',
    'page=4',
    '/tests/pay.spec.ts'
  ])
    expect(clean).toContain(kept);
});

test('FW-008 keeps the reason and leaves out the repeated call log', () => {
  const missing =
    "Error: expect(locator).toBeVisible() failed\n\nLocator: getByRole('button')\nTimeout: 5000ms";
  expect(
    summary(
      '\u001b[31m' + missing + "\u001b[39m\n\nCall log:\n  - waiting for getByRole('button')\n  - retry"
    )
  ).toBe(missing.replace('\n\n', '\n'));
  expect(
    summary(
      'Test timeout of 30000ms exceeded.',
      "Error: locator.click: Test ended.\nCall log:\n  - waiting for getByText('Pay')"
    )
  ).toBe(
    "Test timeout of 30000ms exceeded.\nError: locator.click: Test ended.\nwaiting for getByText('Pay')"
  );
  expect(summary('First problem', 'Second problem')).toBe('First problem');
  expect(summary()).toBeUndefined();
  expect(summary('x'.repeat(5000))).toHaveLength(errorLimit);
  const started = Date.now();
  summary('x'.repeat(3000000));
  expect(Date.now() - started).toBeLessThan(2000);
});

test('FW-009 names the failed step without typed text', () => {
  const click = step("Click getByText('Pay')", 'pw:api', true);
  const outer = step('Check out', 'test.step', true, [
    step('Open the cart', 'test.step', false),
    step('Pay', 'test.step', true, [click])
  ]);
  expect(failedStep([step('Before Hooks', 'hook', false), outer], [])).toBe('Pay');
  expect(failedStep([click], [])).toBe("Click getByText('Pay')");
  expect(failedStep([step('Fill "my "own" secret" getByLabel(\'Password\')', 'pw:api', true)], [])).toBe(
    "Fill [text] getByLabel('Password')"
  );
  expect(failedStep([step('Open', 'test.step', false)], [])).toBeUndefined();
});
