const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { argumentsFor, results, applyTargets, generate } = require('./agent.cjs');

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

test('only returns the last attempt and omits file paths', t => {
  const file = path.join(os.tmpdir(), id + '.jsonl');
  t.after(() => fs.unlinkSync(file));
  const event = { type: 'TEST_FINISHED', testId: 't', title: 'Login', file: 'private' };
  fs.writeFileSync(file, ['FAILED', 'PASSED'].map(status => JSON.stringify({ ...event, status })).join('\n') + '\n{');
  assert.equal(results(file).length, 1);
  assert.equal(results(file)[0].status, 'PASSED');
  assert.equal(results(file)[0].testId, 't');
  assert.equal(results(file)[0].flaky, true);
  assert.ok(!JSON.stringify(results(file)).includes('private'));
});

test('sends why a test failed, within the size that the portal accepts', t => {
  const file = path.join(os.tmpdir(), id + '-reasons.jsonl');
  t.after(() => fs.unlinkSync(file));
  const line = (testId, status, extra) => JSON.stringify({ type: 'TEST_FINISHED', testId, title: 'Login', status, ...extra });
  const reason = { errorMessage: 'Expected: 200', failedStep: 'Sign in' };
  fs.writeFileSync(file, [line('a', 'FAILED', reason), line('b', 'FAILED', reason), line('b', 'PASSED'), line('c', 'FAILED')].join('\n'));
  const [failed, flaky, unknown] = results(file);
  assert.equal(failed.error, 'Expected: 200');
  assert.equal(failed.step, 'Sign in');
  for (const other of [flaky, unknown]) assert.ok(!('error' in other) && !('step' in other));
  const long = { errorMessage: '"'.repeat(1000), failedStep: 'Sign in' };
  fs.writeFileSync(file, Array.from({ length: 2000 }, (_, i) => line('t' + i, 'FAILED', long)).join('\n'));
  const many = results(file);
  assert.equal(many.length, 2000);
  assert.ok(many[0].error && !many.at(-1).error);
  assert.ok(Buffer.byteLength(JSON.stringify(many)) < 3000000);
});

test('a report that is too large leaves out only as many attachments as needed', { timeout: 120000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'testmate-report-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const input = path.join(folder, 'allure-results');
  fs.mkdirSync(input);
  // Random data does not compress, so its size decides whether the report fits.
  const add = (source, bytes) => fs.writeFileSync(path.join(input, source), require('node:crypto').randomBytes(bytes));
  add('video.webm', 2500000);
  // A test that was stopped halfway can leave an incomplete file.
  fs.writeFileSync(path.join(input, 'half-result.json'), '{"uuid":"half","na');
  add('trace.zip', 1500000);
  add('screen.png', 20000);
  const attachments = [
    { name: 'video', type: 'video/webm', source: 'video.webm' },
    { name: 'trace', type: 'application/vnd.allure.playwright-trace', source: 'trace.zip' },
    { name: 'screenshot', type: 'image/png', source: 'screen.png' }
  ];
  const result = { uuid: id, name: 'Large failure', status: 'failed', stage: 'finished', start: 1, stop: 2, labels: [],
    statusDetails: { message: 'Reason for the failure' }, steps: [{ name: 'step', status: 'failed', attachments }] };
  const file = path.join(input, id + '-result.json');
  fs.writeFileSync(file, JSON.stringify(result));
  const report = async () => {
    const data = await generate(folder);
    assert.ok(data.length <= 4000000);
    const html = gunzipSync(Buffer.from(data, 'base64')).toString();
    // The single file holds each report file as a name and its base64 content.
    const files = [...html.matchAll(/\bd\("([^"]+)","([A-Za-z0-9+/=]*)"\)/g)];
    return {
      names: files.map(([, name]) => path.extname(name)).filter(name => name !== '.json').sort(),
      text: files.filter(([, name]) => name.endsWith('.json')).map(([, , body]) => Buffer.from(body, 'base64')).join('\n')
    };
  };
  const withoutVideo = await report();
  assert.deepEqual(withoutVideo.names, ['.png', '.zip']);
  assert.ok(withoutVideo.text.includes('Reason for the failure'));
  assert.ok(withoutVideo.text.includes('leftOutToSaveSpace'));
  add('trace.zip', 5000000);
  const withoutTrace = await report();
  assert.deepEqual(withoutTrace.names, ['.png']);
  assert.ok(withoutTrace.text.includes('Reason for the failure'));
  add('screen.png', 5000000);
  result.steps[0].attachments.push({ name: 'log', type: 'text/plain', source: 'log.txt' });
  add('log.txt', 5000000);
  fs.writeFileSync(file, JSON.stringify(result));
  const bare = await report();
  assert.deepEqual(bare.names, []);
  assert.ok(bare.text.includes('Reason for the failure'));
  assert.ok(bare.text.includes('videos, traces, screenshots, other attachments'));
  // The complete results stay on this machine.
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), result);
  assert.ok(fs.existsSync(path.join(input, 'video.webm')));
  assert.ok(!fs.existsSync(path.join(folder, 'allure-light')));
  add('video.webm', 20000);
  add('trace.zip', 20000);
  add('screen.png', 20000);
  add('log.txt', 200);
  const complete = await report();
  assert.deepEqual(complete.names, ['.png', '.txt', '.webm', '.zip']);
  assert.ok(!complete.text.includes('leftOutToSaveSpace'));
});

test('a report that Allure cannot build because of its size is built without the large files', { timeout: 60000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'testmate-report-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const input = path.join(folder, 'allure-results');
  fs.mkdirSync(input);
  // Its base64 text is longer than the longest string Node allows.
  fs.closeSync(fs.openSync(path.join(input, 'video.webm'), 'w'));
  fs.truncateSync(path.join(input, 'video.webm'), 420000000);
  fs.writeFileSync(path.join(input, id + '-result.json'), JSON.stringify({ uuid: id, name: 'Huge video', status: 'failed',
    stage: 'finished', start: 1, stop: 2, labels: [], steps: [],
    attachments: [{ name: 'video', type: 'video/webm', source: 'video.webm' }] }));
  assert.ok((await generate(folder)).length <= 4000000);
});
