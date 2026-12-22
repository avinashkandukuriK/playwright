import { test as base } from './baseTest';
import { BaseApiClient } from '../core/BaseApiClient';
import { ExecutionService } from '../api/services/executions';
import { env } from '../config/env';

export const test = base.extend<{ executions: ExecutionService; demoApi: BaseApiClient }>({
  executions: async ({ request, evidence }, use) => {
    await use(new ExecutionService(new BaseApiClient(request, evidence, env.urls.apiBaseUrl)));
  },
  demoApi: async ({ request, evidence }, use) => {
    await use(new BaseApiClient(request, evidence, process.env.DEMO_URL!));
  }
});
export { expect } from './baseTest';
