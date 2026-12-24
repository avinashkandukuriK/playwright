import { createServer } from 'node:http';
import { once } from 'node:events';
import { json } from 'node:stream/consumers';
import type { StagingRequest } from '../api/services/executions';

// Follows the TestMate portal's /api/executions contract without contacting it.
function stage(request: StagingRequest) {
  const { executionId, environment, project, grep, workers, headless } = request;
  if (!Number.isInteger(workers) || workers < 1 || workers > 8)
    return { status: 400, body: { error: 'workers must be an integer between 1 and 8' } };
  const args = [
    'runner/run-tests.cjs',
    '--portal',
    '--execution-id=' + executionId,
    '--env=' + environment,
    '--grep=' + grep,
    '--workers=' + workers,
    '--headless=' + headless
  ];
  if (project !== 'all') args.push('--project=' + project);
  return {
    status: 202,
    body: {
      executionId,
      status: 'STAGED',
      receivedAt: new Date().toISOString(),
      request,
      runner: { command: 'node ' + args.join(' '), args, workingDirectory: '.' },
      artifacts: {
        events: 'artifacts/realtime/events.jsonl',
        results: 'artifacts/results/results.json',
        htmlReport: 'artifacts/playwright-report',
        testResults: 'artifacts/test-results'
      }
    }
  };
}

export async function startDemo() {
  const items = new Set<string>();
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname;
    if (path === '/') {
      res.setHeader('content-type', 'text/html');
      res.end(`<!doctype html><button>Load catalog</button><output></output>
    <script>document.querySelector('button').onclick=async()=>{
      const response=await fetch('/api/catalog');
      const result=await response.json();
      document.querySelector('output').textContent=result.count+' items';
    }</script>`);
      return;
    }
    if (path === '/disconnect') {
      req.socket.destroy();
      return;
    }
    res.setHeader('content-type', 'application/json');
    if (path === '/api/executions' && req.method === 'POST') {
      json(req)
        .then((body) => stage(body as StagingRequest))
        .catch(() => ({ status: 400, body: { error: 'Invalid JSON' } }))
        .then(({ status, body }) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        });
      return;
    }
    if (path === '/api/catalog') {
      res.end(JSON.stringify({ count: 2, status: 'ok' }));
      return;
    }
    if (path.startsWith('/api/items/')) {
      if (req.method === 'POST') {
        items.add(path);
        res.statusCode = 201;
      }
      if (req.method === 'DELETE') items.delete(path);
      res.end(JSON.stringify({ available: items.has(path) }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ status: 'missing' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Unable to bind local demo');
  process.env.DEMO_URL = 'http://127.0.0.1:' + address.port;
  return async () => {
    server.close();
    server.closeAllConnections();
    await once(server, 'close');
    if (items.size) throw new Error('Demo records survived test cleanup');
  };
}
