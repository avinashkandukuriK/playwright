const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs } = require('./run-tests.cjs');

test('passes portal parameters and a zero retry count to Playwright', () => {
  const options = parseArgs(['--portal', '--execution-id=run-42', '--env', 'dev',
    '--workers=2', '--retries=0', '--grep', '@smoke|@reference', '--', '--list']);
  assert.deepEqual(options.env, {
    PORTAL_MODE: 'true', PORTAL_EXECUTION_ID: 'run-42', TEST_ENV: 'dev', WORKERS: '2', RETRIES: '0'
  });
  assert.deepEqual(options.playwrightArgs, ['--workers=2', '--retries=0', '--grep=@smoke|@reference', '--list']);
});

for (const arg of ['--workers=0', '--retries=-1', '--retries=', '--workers=1.5', '--env=unknown', '--headless=no', '--project']) {
  test('rejects ' + arg, () => assert.throws(() => parseArgs([arg])));
}
