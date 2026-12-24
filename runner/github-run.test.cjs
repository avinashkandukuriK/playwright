const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { readJob, browsersFor, collector } = require('./github-run.cjs');

const env = {
  TESTMATE_RUN_ID: require('node:crypto').randomUUID(),
  TESTMATE_ENVIRONMENT: 'qa',
  TESTMATE_PROJECT: 'chromium',
  TESTMATE_GREP: '@smoke',
  TESTMATE_WORKERS: '2'
};

test('accepts supported values and always hides the browser', () => {
  const job = readJob(env);
  assert.equal(job.id, env.TESTMATE_RUN_ID);
  assert.deepEqual(job.request, { environment: 'qa', project: 'chromium', grep: '@smoke', workers: 2, headless: true });
});

test('rejects unsupported values before any browser is installed', () => {
  for (const change of [
    { TESTMATE_RUN_ID: '../x' },
    { TESTMATE_ENVIRONMENT: 'prod' },
    { TESTMATE_PROJECT: '--config=x' },
    { TESTMATE_GREP: '.*' },
    { TESTMATE_WORKERS: '9' },
    { TESTMATE_WORKERS: '' }
  ]) assert.throws(() => readJob({ ...env, ...change }));
});

test('only uses target addresses that the repository approved', () => {
  const target = { ...env, TESTMATE_TARGET_URL: 'https://qa.example.com/' };
  assert.throws(() => readJob(target), /not approved/);
  const approved = { ...target, TESTMATE_QA_BASE_URL_ALLOWLIST: 'https://qa.example.com/' };
  assert.equal(readJob(approved).targets.url, 'https://qa.example.com/');
  assert.equal(approved.BASE_URL, undefined);
});

test('installs only the browsers a run needs', () => {
  assert.deepEqual(browsersFor('api'), []);
  assert.deepEqual(browsersFor('mobile-chrome'), ['chromium']);
  assert.deepEqual(browsersFor('webkit'), ['webkit']);
  assert.deepEqual(browsersFor('all'), ['chromium', 'firefox', 'webkit']);
});

test('keeps the last update and the report', async () => {
  const { saved, post } = collector();
  await post('update', { status: 'RUNNING' });
  await post('update', { status: 'PASSED' });
  await post('publish', { html: 'data' });
  await post('heartbeat');
  assert.deepEqual(saved, { update: { status: 'PASSED' }, html: 'data' });
});

test('the workflow never places an input inside a shell command', () => {
  const file = readFileSync(path.join(__dirname, '../.github/workflows/testmate.yml'), 'utf8');
  const commands = file.split('\n').filter(line => /^\s*(- )?run:/.test(line));
  assert.ok(commands.length >= 3);
  for (const line of commands) assert.ok(!line.includes('${{'), line);
});
