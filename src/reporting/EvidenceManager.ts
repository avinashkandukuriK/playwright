import { randomUUID } from 'node:crypto';
import type { TestInfo } from '@playwright/test';
import { safeBody, safeHeaders, safeUrl, bodyLimit } from './EvidenceSanitizer';

export interface Exchange {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  started: number;
  step: string;
}
interface Reply {
  status: number;
  headers: Record<string, string>;
  body: () => Promise<Buffer>;
}
export class EvidenceManager {
  private count = 0;
  constructor(private readonly info: TestInfo) {}
  async record(exchange: Exchange, response?: Reply, error?: unknown) {
    const id = randomUUID();
    const index = ++this.count;
    const durationMs = Math.max(0, Date.now() - exchange.started);
    const request = {
      method: exchange.method,
      url: safeUrl(exchange.url),
      headers: safeHeaders(exchange.headers),
      body: safeBody(exchange.body, exchange.headers['content-type'] || '')
    };
    let reply;
    if (response) {
      const type = response.headers['content-type'] || '';
      let body: unknown = '[non-JSON payload omitted]';
      if (Number(response.headers['content-length']) > bodyLimit) body = '[payload exceeds 8 KiB]';
      else if (type.includes('json')) {
        try {
          body = safeBody(await response.body(), type);
        } catch {
          body = '[response unavailable]';
        }
      }
      reply = { status: response.status, headers: safeHeaders(response.headers), body };
    }
    const transportError = response
      ? undefined
      : (String(error).match(/ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|timeout|ERR_[A-Z_]+/i)?.[0] ??
        'Network request failed');
    const evidence = {
      id,
      testId: this.info.testId,
      attempt: this.info.retry,
      step: exchange.step,
      durationMs,
      request,
      response: reply,
      transportError
    };
    const body = JSON.stringify(evidence, null, 2);
    const bounded =
      Buffer.byteLength(body) <= 24576
        ? body
        : JSON.stringify({
            ...evidence,
            request: { ...request, body: '[omitted]' },
            response: reply && { ...reply, body: '[omitted]' }
          });
    await this.info.attach(
      'HTTP ' + index + ' ' + exchange.method + ' ' + (reply?.status ?? 'transport error'),
      { body: Buffer.from(bounded), contentType: 'application/json' }
    );
  }
}
