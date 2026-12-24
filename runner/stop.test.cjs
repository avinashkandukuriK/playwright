const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { idleDelay, runTests } = require('./agent.cjs');

const args = [path.join(__dirname, 'run-tests.cjs'), '--config=runner/fixtures/long-run/playwright.config.cjs'];

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function until(check, message) {
  for (const end = Date.now() + 30000; Date.now() < end; await sleep(100)) if (check()) return;
  assert.fail(message);
}

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'testmate-stop-'));
  let pids = [];
  t.after(() => {
    for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGKILL');
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  return {
    env: { ...process.env, LONG_RUN_DIR: dir },
    async started() {
      const file = path.join(dir, 'pids.json');
      await until(() => existsSync(file), 'The fixture did not start');
      pids = JSON.parse(readFileSync(file, 'utf8'));
      assert.ok(pids.every(alive));
    },
    stopped: () => until(() => !pids.some(alive), 'Processes survived')
  };
}

test('stops every test process when the agent dies', async t => {
  const { env, started, stopped } = fixture(t);
  const agent = spawn(process.execPath, ['-e',
    `require(${JSON.stringify(path.join(__dirname, 'agent.cjs'))})
      .runTests(${JSON.stringify(args)}, process.env, async () => {})`], { env, stdio: 'ignore' });
  await started();
  agent.kill('SIGKILL');
  await stopped();
});

test('stops the run when the portal rejects its lease', async t => {
  const { env, started, stopped } = fixture(t);
  let reject = false;
  const run = runTests(args, env, async () => {
    if (reject) throw Object.assign(new Error('update returned 409'), { status: 409 });
  }, { every: 200 });
  await started();
  reject = true;
  assert.equal((await run).lost, true);
  await stopped();
});

test('tolerates a short portal outage and stops after a long one', async t => {
  const { env, started, stopped } = fixture(t);
  let online = true;
  let settled = false;
  const run = runTests(args, env, async () => {
    if (!online) throw new Error('offline');
  }, { every: 100, patience: 3000 });
  void run.finally(() => { settled = true; });
  await started();
  online = false;
  await sleep(1000);
  assert.equal(settled, false);
  assert.equal((await run).lost, true);
  await stopped();
});

test('stops the run when the agent shuts down', async t => {
  const { env, started, stopped } = fixture(t);
  const shutdown = new AbortController();
  const run = runTests(args, env, async () => {}, { signal: shutdown.signal });
  await started();
  shutdown.abort();
  const { code, lost } = await run;
  assert.notEqual(code, 0);
  assert.equal(lost, false);
  await stopped();
});

test('polls less often only after five idle minutes and accepts older portals', () => {
  assert.equal(idleDelay(0, 60000), 20000);
  assert.equal(idleDelay(300000, 60000), 60000);
  assert.equal(idleDelay(300000, undefined), 20000);
  assert.equal(idleDelay(300000, 1), 20000);
  assert.equal(idleDelay(300000, 1e9), 60000);
});
