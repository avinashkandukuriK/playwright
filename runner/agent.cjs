const { spawn } = require('node:child_process');
const { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const os = require('node:os');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { setTimeout: sleep } = require('node:timers/promises');
const root = path.resolve(__dirname, '..');
const runId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function pruneRuns() {
  const folder = path.join(root, 'artifacts', 'runs');
  if (!existsSync(folder)) return;
  const cutoff = Date.now() - 10 * 86400000;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory() || !runId.test(entry.name)) continue;
    const location = path.join(folder, entry.name);
    const events = path.join(location, 'realtime', 'events.jsonl');
    if (existsSync(events) && statSync(events).birthtimeMs <= cutoff) {
      rmSync(location, { recursive: true, force: true });
    }
  }
}

function argumentsFor({ id, request }) {
  const { environment, project, grep, workers, headless } = request;
  if (!runId.test(id) ||
      !['dev', 'qa', 'stage'].includes(environment) ||
      !['chromium', 'firefox', 'webkit', 'mobile-chrome', 'all', 'api'].includes(project) ||
      !['@smoke', '@reference', '@negative', '@web', '@api', '@ui', '@regression'].includes(grep) ||
      typeof headless !== 'boolean' || !Number.isInteger(workers) || workers < 1 || workers > 8) {
    throw new Error('Unsupported job parameters');
  }
  if (grep === '@api' && !['all', 'api'].includes(project)) throw new Error('Select the API project');
  if (project === 'api' && ['@ui', '@web', '@reference'].includes(grep)) throw new Error('Select a UI project');
  const args = ['runner/run-tests.cjs', '--portal', '--execution-id=' + id, '--env=' + environment,
    '--grep=' + grep, '--workers=' + workers, '--headless=' + headless];
  if (project !== 'all') args.push('--project=' + project);
  return args;
}

// Reasons for failures may use this much of an update, which the portal limits to 3 MB.
const reasonBudget = 1500000;

function results(file) {
  if (!existsSync(file)) return [];
  const tests = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; } // incomplete last write
    if (event.type !== 'TEST_FINISHED') continue;
    const { title, projectName, status, durationMs, retry, errorMessage, failedStep } = event;
    const previous = tests.get(event.testId);
    tests.set(event.testId, { title, projectName, status, durationMs, retry,
      testId: event.testId, failureCategory: event.failureCategory, error: errorMessage, step: failedStep,
      flaky: status === 'PASSED' && !!previous && previous.status !== 'SKIPPED' });
  }
  let used = 0;
  return [...tests.values()].map(({ error, step, ...test }) => {
    if (!error && !step) return test;
    used += Buffer.byteLength(JSON.stringify([error, step]));
    return used > reasonBudget ? test : { ...test, error, step };
  });
}

function childEnv() {
  const env = { ...process.env };
  for (const key of ['TESTMATE_ADMIN_TOKEN','TESTMATE_RUNNER_TOKEN','TESTMATE_OPERATOR_TOKEN']) delete env[key];
  return env;
}

function applyTargets(env, job) {
  for (const [field, key] of [['url', 'BASE_URL'], ['api', 'API_BASE_URL']]) {
    if (!job.targets?.[field]) continue;
    const target = new URL(job.targets[field]);
    const setting = 'TESTMATE_' + job.request.environment.toUpperCase() + '_' + key + '_ALLOWLIST';
    const allowed = (env[setting] || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password ||
        target.search || target.hash || !allowed.some(v => new URL(v).href === target.href)) {
      throw Error('Target not approved in ' + setting);
    }
    env[key] = target.href;
  }
}

async function discover(signal) {
  const {stdout} = await execFile(process.execPath, [
    require.resolve('@playwright/test/cli'), 'test', '--list', '--reporter=./runner/discovery.cjs'
  ], {cwd:root, env:childEnv(), signal, timeout:60000, maxBuffer:4000000, windowsHide:true});
  const line=stdout.split(/\r?\n/).find(s=>s.startsWith('TESTMATE_INVENTORY='));
  if (!line) throw Error('Missing test inventory');
  return JSON.parse(line.slice('TESTMATE_INVENTORY='.length));
}

// Attachments left out of a report that is too large to send, in this order.
const heavy = [
  ['videos', a => /^video\//.test(a.type)],
  ['traces', a => a.type === 'application/vnd.allure.playwright-trace' || /\.zip$/.test(a.source)],
  ['screenshots', a => /^image\//.test(a.type)],
  ['other attachments', () => true]
];

// Copies the Allure results without some attachments. The originals stay complete.
function lighten(input, output, kinds) {
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  const dropped = new Set();
  const names = new Set();
  const strip = node => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node.attachments)) {
      node.attachments = node.attachments.filter(a => {
        const kind = kinds.find(([, matches]) => matches(a));
        if (!kind) return true;
        dropped.add(a.source);
        names.add(kind[0]);
        return false;
      });
    }
    Object.values(node).forEach(strip);
    return node;
  };
  const files = readdirSync(input, { withFileTypes: true }).filter(f => f.isFile()).map(f => f.name);
  const records = files.filter(f => /-(result|container|globals)\.json$/.test(f));
  for (const file of records) {
    let record;
    try {
      record = JSON.parse(readFileSync(path.join(input, file), 'utf8'));
    } catch {
      continue; // An interrupted test can leave half a file, which Allure cannot read either.
    }
    writeFileSync(path.join(output, file), JSON.stringify(strip(record)));
  }
  for (const file of files) {
    if (!records.includes(file) && !dropped.has(file)) copyFileSync(path.join(input, file), path.join(output, file));
  }
  appendFileSync(path.join(output, 'environment.properties'),
    `\nleftOutToSaveSpace=${[...names].join(', ')}\n`);
  return { total: dropped.size, names: [...names].join(', ') };
}

// Builds the single-file report. Returns undefined when it is too large to send.
async function build(input, output, signal) {
  const env = { ...childEnv(), NO_UPDATE_NOTIFIER: '1' };
  await execFile(process.execPath, [path.join(root, 'node_modules/allure/cli.js'), 'awesome',
    '--single-file', '--output', output, input], { cwd: root, env, signal, timeout: 120000, windowsHide: true });
  const html = path.join(output, 'index.html');
  if (!existsSync(html)) throw Error('Allure could not write the report');
  if (statSync(html).size > 32 * 1024 * 1024) return;
  const data = gzipSync(readFileSync(html)).toString('base64');
  return data.length > 4000000 ? undefined : data;
}

async function generate(folder, signal) {
  const output = path.join(folder, 'allure-single');
  const input = path.join(folder, 'allure-results');
  const light = path.join(folder, 'allure-light');
  if (!readdirSync(input).some(f => f.endsWith('-result.json'))) throw Error('No Allure results');
  // Very large attachments can also make Allure itself fail, so a failed build is tried again with fewer.
  let failure;
  const attempt = source => {
    rmSync(output, { recursive: true, force: true });
    return build(source, output, signal).catch(err => {
      if (signal?.aborted) throw err;
      failure = err;
    });
  };
  let data = await attempt(input);
  let removed = 0;
  try {
    for (let count = 1; !data && count <= heavy.length; count++) {
      const { total, names } = lighten(input, light, heavy.slice(0, count));
      if (total === removed) continue;
      removed = total;
      data = await attempt(light);
      if (data) console.log('Allure report was too large. Left out:', names);
    }
  } finally {
    rmSync(light, { recursive: true, force: true });
  }
  if (!data) throw failure || Error('Report exceeds the upload limit');
  return data;
}

// Check often after recent work, then follow the portal's advice while idle.
function idleDelay(idleFor, advised) {
  if (idleFor < 300000 || !Number.isFinite(advised)) return 20000;
  return Math.min(60000, Math.max(20000, advised));
}

// Runs the tests until they finish, the agent shuts down, or the portal stops
// tracking the run. A portal marks a run interrupted after two silent minutes.
async function runTests(args, env, update, { signal, every = 12000, patience = 120000 } = {}) {
  if (signal?.aborted) return { code: 1, lost: false };
  const child = spawn(process.execPath, args, { cwd: root, shell: false,
    stdio: ['inherit', 'inherit', 'inherit', 'ipc'], env: { ...env, TESTMATE_SUPERVISED: '1' } });
  const stop = () => { if (child.connected) child.disconnect(); };
  signal?.addEventListener('abort', stop, { once: true });
  let lost = false;
  let pending;
  let accepted = Date.now();
  const heartbeat = setInterval(() => {
    if (pending || lost) return;
    const sent = Date.now();
    pending = update().then(() => { accepted = sent; }, err => {
      console.warn(err.message);
      if (err.status !== 409 && Date.now() - accepted < patience) return;
      lost = true;
      console.warn('The portal no longer tracks this run.');
      stop();
    }).finally(() => { pending = undefined; });
  }, every);
  try {
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      // Disconnecting the channel here suppresses the close event, so wait for exit.
      child.once('exit', resolve);
    });
    return { code, get lost() { return lost; } };
  } finally {
    clearInterval(heartbeat);
    signal?.removeEventListener('abort', stop);
    await pending;
  }
}

async function execute(job, post, signal) {
  if (!runId.test(job.id)) throw new Error('Invalid job ID');
  const folder = path.join(root, 'artifacts', 'runs', job.id);
  const file = path.join(folder, 'realtime', 'events.jsonl');
  const start = Date.now();
  const update = status => post('update', {
    id: job.id, lease: job.lease, status, tests: results(file), durationMs: Date.now() - start,
    generating: status !== 'RUNNING' && !signal?.aborted
  });
  let passed = false;
  try {
    const args = argumentsFor(job);
    const env = { ...childEnv(), TESTMATE_ARTIFACTS: folder, PORTAL_REPORTER_OUTPUT: file };
    applyTargets(env,job);
    console.log('Running', job.id);
    const outcome = await runTests(args, env, () => update('RUNNING'), { signal });
    if (outcome.lost) return;
    passed = outcome.code === 0 && results(file).length > 0;
  } catch (err) {
    console.error(err.message);
  }
  const status = passed ? 'PASSED' : 'FAILED';
  for (let attempt = 0; ; attempt++) {
    try {
      await update(status);
      console.log(job.id, status);
      break;
    } catch (err) {
      if (attempt >= 3 || err.status === 409 || signal?.aborted) throw err;
      await sleep(2000 * (attempt + 1));
    }
  }
  if (signal?.aborted) return;
  const ref = { id: job.id, lease: job.lease };
  const publishing = setInterval(() => post('heartbeat').catch(() => {}), 20000);
  try {
    const html = await generate(folder, signal);
    await post('publish', { ...ref, html });
    console.log('Published Allure report', job.id);
  } catch {
    console.warn('Allure report unavailable. Check local results, Node 24 and report size.');
    await post('publish', ref).catch(() => {});
  } finally {
    clearInterval(publishing);
  }
}

async function main() {
  const config = path.join(root, '.env.runner');
  if (existsSync(config)) process.loadEnvFile(config);
  const url = new URL(process.env.TESTMATE_URL || 'https://testmate-portal.vercel.app');
  const token = process.env.TESTMATE_RUNNER_TOKEN;
  const projectKey = process.env.TESTMATE_PROJECT_ID ?? 'main';
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(projectKey)) throw new Error('Invalid TESTMATE_PROJECT_ID');
  if (!token || token.length < 32) throw new Error('Set TESTMATE_RUNNER_TOKEN in .env.runner');
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('HTTPS is required');
  }
  const { chromium, firefox, webkit } = require('@playwright/test');
  const projects = ['api'];
  if (existsSync(chromium.executablePath())) projects.push('chromium', 'mobile-chrome');
  if (existsSync(firefox.executablePath())) projects.push('firefox');
  if (existsSync(webkit.executablePath())) projects.push('webkit');
  const agent = { name: (process.env.TESTMATE_RUNNER_NAME || os.hostname()).replace(/[^\w.-]/g, '-').slice(0,64), os: os.platform(),
    version:require('@playwright/test/package.json').version, projects, targets:true };
  async function post(action, body = {}) {
    const response = await fetch(new URL('/api/runs/' + action, url), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-TestMate-Project': projectKey },
      body: JSON.stringify({ ...body, agent })
    });
    if (!response.ok) throw Object.assign(new Error(action + ' returned ' + response.status), { status: response.status });
    return response.json();
  }
  const once = process.argv.includes('--once');
  const shutdown = new AbortController();
  const { signal } = shutdown;
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    process.on(name, () => {
      if (!signal.aborted) console.log('Stopping the agent');
      shutdown.abort();
    });
  }
  const pause = ms => sleep(ms, undefined, { signal }).catch(() => {});
  console.log('Polling', url.origin);
  let nextCleanup = 0;
  let synchronized = -1;
  let retryAfter = 0;
  let idleSince = Date.now();
  let advised;
  while (!signal.aborted) {
    try {
      if (Date.now() >= nextCleanup) {
        pruneRuns();
        nextCleanup = Date.now() + 3600000;
      }
      const { job, sync, idleWait } = await post('claim');
      advised = idleWait;
      if (job) {
        await execute(job, post, signal);
        idleSince = Date.now();
      }
      else if (once) console.log('Queue empty');
      if (typeof sync === 'number' && synchronized < sync && Date.now() >= retryAfter && !signal.aborted) {
        try {
          const cases = await discover(signal);
          await post('inventory', {kind:'inventory', cases, source:agent.name});
          synchronized = sync;
          console.log('Synchronized', cases.length, 'test cases');
        } catch {
          retryAfter = Date.now() + 120000;
          console.warn('Test discovery failed. Check Playwright --list and portal connectivity.');
        }
      }
    } catch (err) {
      if (once || [401, 403].includes(err.status)) throw err;
      console.warn(err.message);
      await pause(15000);
    }
    if (once) return;
    if (Date.now() - idleSince > 3600000) {
      console.log('Stopping after one idle hour. Run npm run agent to resume.');
      return;
    }
    await pause(idleDelay(Date.now() - idleSince, advised));
  }
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { argumentsFor, results, generate, execute, discover, applyTargets, idleDelay, runTests };
