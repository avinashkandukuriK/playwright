// Runs one TestMate job on a GitHub machine and leaves a results folder for the portal to collect.
// The portal cannot be reached from here, so nothing is sent to it and no runner token is needed.
const { appendFileSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { argumentsFor, applyTargets, discover, execute } = require('./agent.cjs');

const output = path.resolve(__dirname, '..', 'artifacts', 'github');

function readJob(env) {
  const job = {
    id: env.TESTMATE_RUN_ID || '',
    request: {
      environment: env.TESTMATE_ENVIRONMENT,
      project: env.TESTMATE_PROJECT,
      grep: env.TESTMATE_GREP,
      workers: Number(env.TESTMATE_WORKERS),
      headless: true
    },
    targets: { url: env.TESTMATE_TARGET_URL || '', api: env.TESTMATE_TARGET_API || '' }
  };
  argumentsFor(job); // rejects anything outside the supported values
  applyTargets({ ...env }, job); // rejects targets that this repository has not approved
  return job;
}

function browsersFor(project) {
  if (project === 'api') return [];
  if (project === 'all') return ['chromium', 'firefox', 'webkit'];
  return [project === 'mobile-chrome' ? 'chromium' : project];
}

// Stands in for the portal: keeps the last update and the report instead of sending them.
function collector() {
  const saved = { update: null, html: null };
  const post = async (action, body = {}) => {
    if (action === 'update') saved.update = body;
    if (action === 'publish' && body.html) saved.html = body.html;
    return {};
  };
  return { saved, post };
}

async function inventory() {
  try {
    return await discover();
  } catch {
    console.warn('Test discovery failed. The results are not affected.');
    return null;
  }
}

function save(result, html) {
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  if (html) writeFileSync(path.join(output, 'report.html.gz'), Buffer.from(html, 'base64'));
  writeFileSync(path.join(output, 'result.json'), JSON.stringify(result));
}

async function main() {
  const action = process.argv[2];
  const job = readJob(process.env);
  if (action === 'plan') {
    const browsers = browsersFor(job.request.project).join(' ');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'browsers=' + browsers + '\n');
    console.log('Browsers to install:', browsers || 'none');
    return;
  }
  if (action !== 'run') throw new Error('Expected plan or run');
  const { saved, post } = collector();
  await execute(job, post);
  const { status, durationMs, tests } = saved.update;
  save({
    version: 1,
    id: job.id,
    revision: process.env.GITHUB_SHA || null,
    request: job.request,
    status,
    durationMs,
    tests,
    report: !!saved.html,
    inventory: await inventory()
  }, saved.html);
  if (status !== 'PASSED') process.exitCode = 1;
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { readJob, browsersFor, collector };
