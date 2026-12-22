const { spawn } = require('node:child_process');
const { existsSync, readFileSync, readdirSync, statSync, rmSync } = require('node:fs');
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

function results(file) {
  if (!existsSync(file)) return [];
  const tests = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    let event;
    try { event = JSON.parse(line); } catch { continue; } // incomplete last write
    if (event.type !== 'TEST_FINISHED') continue;
    const { title, projectName, status, durationMs, retry } = event;
    const previous = tests.get(event.testId);
    tests.set(event.testId, { title, projectName, status, durationMs, retry,
      testId: event.testId, failureCategory: event.failureCategory,
      flaky: status === 'PASSED' && !!previous && previous.status !== 'SKIPPED' });
  }
  return [...tests.values()];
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

async function discover() {
  const {stdout} = await execFile(process.execPath, [
    require.resolve('@playwright/test/cli'), 'test', '--list', '--reporter=./runner/discovery.cjs'
  ], {cwd:root, env:childEnv(), timeout:60000, maxBuffer:4000000, windowsHide:true});
  const line=stdout.split(/\r?\n/).find(s=>s.startsWith('TESTMATE_INVENTORY='));
  if (!line) throw Error('Missing test inventory');
  return JSON.parse(line.slice('TESTMATE_INVENTORY='.length));
}

async function generate(folder) {
  const output = path.join(folder, 'allure-single');
  const input = path.join(folder, 'allure-results');
  if (!readdirSync(input).some(f => f.endsWith('-result.json'))) throw Error('No Allure results');
  const env = { ...childEnv(), NO_UPDATE_NOTIFIER: '1' };
  await execFile(process.execPath, [path.join(root, 'node_modules/allure/cli.js'), 'awesome',
    '--single-file', '--output', output, input], { cwd: root, env, timeout: 120000, windowsHide: true });
  const html = path.join(output, 'index.html');
  if (statSync(html).size > 32 * 1024 * 1024) throw Error('Report too large');
  const data = gzipSync(readFileSync(html)).toString('base64');
  if (data.length > 4000000) throw Error('Report exceeds the upload limit');
  return data;
}

async function execute(job, post) {
  if (!runId.test(job.id)) throw new Error('Invalid job ID');
  const folder = path.join(root, 'artifacts', 'runs', job.id);
  const file = path.join(folder, 'realtime', 'events.jsonl');
  const start = Date.now();
  const update = status => post('update', {
    id: job.id, lease: job.lease, status, tests: results(file), durationMs: Date.now() - start,
    generating: status !== 'RUNNING'
  });
  let passed = false;
  let pending;
  let heartbeat;
  try {
    const args = argumentsFor(job);
    const env = { ...childEnv(), TESTMATE_ARTIFACTS: folder, PORTAL_REPORTER_OUTPUT: file };
    applyTargets(env,job);
    console.log('Running', job.id);
    const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env, shell: false });
    heartbeat = setInterval(() => {
      if (!pending) {
        pending = update('RUNNING').catch(err => console.warn(err.message))
          .finally(() => { pending = undefined; });
      }
    }, 12000);
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    passed = code === 0 && results(file).length > 0;
  } catch (err) {
    console.error(err.message);
  } finally {
    clearInterval(heartbeat);
    await pending;
  }
  const status = passed ? 'PASSED' : 'FAILED';
  for (let attempt = 0; ; attempt++) {
    try {
      await update(status);
      console.log(job.id, status);
      break;
    } catch (err) {
      if (attempt >= 3 || err.status === 409) throw err;
      await sleep(2000 * (attempt + 1));
    }
  }
  const ref = { id: job.id, lease: job.lease };
  const publishing = setInterval(() => post('heartbeat').catch(() => {}), 20000);
  try {
    const html = await generate(folder);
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
  let stopping = false;
  process.on('SIGINT', () => { stopping = true; });
  console.log('Polling', url.origin);
  let nextCleanup = 0;
  let synchronized = -1;
  let retryAfter = 0;
  let idleSince = Date.now();
  while (!stopping) {
    try {
      if (Date.now() >= nextCleanup) {
        pruneRuns();
        nextCleanup = Date.now() + 3600000;
      }
      const { job, sync } = await post('claim');
      if (job) {
        await execute(job, post);
        idleSince = Date.now();
      }
      else if (once) console.log('Queue empty');
      if (typeof sync === 'number' && synchronized < sync && Date.now() >= retryAfter) {
        try {
          const cases = await discover();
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
      await sleep(15000);
    }
    if (once) return;
    if (Date.now() - idleSince > 3600000) {
      console.log('Stopping after one idle hour. Run npm run agent to resume.');
      return;
    }
    if (!stopping) await sleep(20000);
  }
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { argumentsFor, results, generate, execute, discover, applyTargets };
