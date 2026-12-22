import { test, type APIRequestContext, type APIResponse } from '@playwright/test';
import { EvidenceManager } from '../reporting/EvidenceManager';
import { safeUrl } from '../reporting/EvidenceSanitizer';

type Options = NonNullable<Parameters<APIRequestContext['fetch']>[1]>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export class BaseApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly evidence: EvidenceManager,
    private readonly baseUrl: string,
    private readonly token?: string
  ) {}
  async send(
    method: Method,
    path: string,
    options: Omit<Options, 'method' | 'failOnStatusCode'> = {}
  ): Promise<APIResponse> {
    const url = new URL(path, this.baseUrl);
    if (url.origin !== new URL(this.baseUrl).origin || url.username || url.password)
      throw new Error('Unexpected API origin');
    const step = method + ' ' + safeUrl(url.href);
    return test.step(step, async () => {
      const headers: Record<string, string> = {
        accept: 'application/json',
        ...(options.data !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(this.token ? { authorization: 'Bearer ' + this.token } : {}),
        ...options.headers
      };
      const exchange = { step, method, url: url.href, headers, body: options.data, started: Date.now() };
      let response: APIResponse;
      try {
        response = await this.request.fetch(url.href, {
          ...options,
          method,
          headers,
          failOnStatusCode: false,
          maxRedirects: 0
        });
      } catch (error) {
        await this.evidence.record(exchange, undefined, error);
        throw new Error(step + ' transport failed. See sanitized HTTP evidence.');
      }
      await this.evidence.record(exchange, {
        status: response.status(),
        headers: response.headers(),
        body: () => response.body()
      });
      return response;
    });
  }
}
