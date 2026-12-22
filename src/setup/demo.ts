import { createServer } from 'node:http';
import { once } from 'node:events';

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
