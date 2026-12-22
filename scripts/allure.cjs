const { spawnSync } = require('node:child_process');
const path = require('node:path');

const [action, runId] = process.argv.slice(2);
if (!['generate', 'open'].includes(action) ||
    (runId !== undefined && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(runId))) {
  throw new Error('Expected generate or open, optionally followed by a portal run UUID.');
}

const root = runId ? path.join('artifacts', 'runs', runId) : process.env.TESTMATE_REPORT_DIR || 'reports';
const report = path.join(root, 'allure-report');
const results = path.join(root, 'allure-results');
const options = action === 'generate'
  ? ['generate', results, '--output', report, '--clean']
  : ['open', report, '--host', '127.0.0.1'];

const [major, minor] = process.versions.node.split('.').map(Number);
const cli = path.resolve('node_modules/allure/cli.js');
const args = major > 22 || (major === 22 && minor >= 18)
  ? [cli, ...options]
  : [process.env.npm_execpath, 'exec', '--yes', '--package=node@24', '--', 'node', cli, ...options];
const child = spawnSync(process.execPath, args, { stdio: 'inherit' });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
