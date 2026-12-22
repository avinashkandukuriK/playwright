const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { argumentsFor, results, applyTargets } = require('./agent.cjs');

const id = require('node:crypto').randomUUID();
const request = { environment: 'qa', project: 'all', grep: '@reference', workers: 2, headless: true };

test('workspace URLs require exact approval for the requested profile and target type', () => {
  const env = { TESTMATE_QA_BASE_URL_ALLOWLIST: 'https://qa.example.com' };
  const job = { request, targets: { url: 'https://qa.example.com/' } };
  assert.throws(() => applyTargets({}, job));
  assert.throws(() => applyTargets(env, { ...job, request: { ...request, environment: 'dev' } }));
  assert.throws(() => applyTargets(env, { ...job, targets: { api: job.targets.url } }));
  assert.throws(() => applyTargets(env, { ...job, targets: { url: 'https://qa.example.com/other' } }));
  applyTargets(env, job);
  assert.equal(env.BASE_URL, 'https://qa.example.com/');
});

test('constructs runner arguments locally and ignores extra fields', () => {
  const args = argumentsFor({ id, request, command: 'ignored' });
  assert.deepEqual(args, ['runner/run-tests.cjs', '--portal', '--execution-id=' + id,
    '--env=qa', '--grep=@reference', '--workers=2', '--headless=true']);
  for (const invalid of [{ project: '--config' }, { workers: 9 }, { grep: '.*' }, { headless: 'true' }]) {
    assert.throws(() => argumentsFor({ id, request: { ...request, ...invalid } }));
  }
  assert.throws(() => argumentsFor({ id: '../', request }));
});

test('isolates browser-free API jobs', () => {
  const api = { ...request, project: 'api', grep: '@api' };
  assert.ok(argumentsFor({ id, request: api }).includes('--project=api'));
  assert.throws(() => argumentsFor({ id, request: { ...api, project: 'firefox' } }));
});

test('only returns the last attempt and omits file paths and errors', t => {
  const file = path.join(os.tmpdir(), id + '.jsonl');
  t.after(() => fs.unlinkSync(file));
  const event = { type: 'TEST_FINISHED', testId: 't', title: 'Login', errorMessage: 'private', file: 'private' };
  fs.writeFileSync(file, ['FAILED', 'PASSED'].map(status => JSON.stringify({ ...event, status })).join('\n') + '\n{');
  assert.equal(results(file).length, 1);
  assert.equal(results(file)[0].status, 'PASSED');
  assert.equal(results(file)[0].testId, 't');
  assert.equal(results(file)[0].flaky, true);
  assert.ok(!JSON.stringify(results(file)).includes('private'));
});
