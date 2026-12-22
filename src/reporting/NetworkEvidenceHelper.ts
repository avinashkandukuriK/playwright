import type { BrowserContext, Request } from '@playwright/test';
import type { EvidenceManager, Exchange } from './EvidenceManager';

export function observeNetwork(context: BrowserContext, evidence: EvidenceManager, origins: string[]) {
  const exchanges = new Map<Request, Exchange>();
  const writes: Promise<void>[] = [];
  const start = (request: Request) => {
    const url = new URL(request.url());
    if (
      !['xhr', 'fetch'].includes(request.resourceType()) ||
      !origins.includes(url.origin) ||
      /analytics|telemetry|beacon|metrics/i.test(url.pathname)
    )
      return;
    exchanges.set(request, {
      url: url.href,
      headers: request.headers(),
      method: request.method(),
      body: request.postDataBuffer(),
      started: Date.now(),
      step: 'Browser ' + request.resourceType()
    });
  };
  const finish = (request: Request) => {
    const exchange = exchanges.get(request);
    if (!exchange) return;
    exchanges.delete(request);
    writes.push(
      (async () => {
        const response = await request.response();
        await evidence.record(
          exchange,
          response
            ? { status: response.status(), headers: response.headers(), body: () => response.body() }
            : undefined,
          request.failure()?.errorText
        );
      })()
    );
  };
  context.on('request', start);
  context.on('requestfinished', finish);
  context.on('requestfailed', finish);
  return async () => {
    context.off('request', start);
    context.off('requestfinished', finish);
    context.off('requestfailed', finish);
    for (const request of exchanges.keys()) finish(request);
    await Promise.all(writes);
  };
}
