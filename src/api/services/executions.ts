import type { TestEnvironment } from '../../types/execution';
import type { BaseApiClient } from '../../core/BaseApiClient';

export interface StagingRequest {
  executionId: string;
  environment: TestEnvironment;
  project: 'chromium' | 'firefox' | 'webkit' | 'mobile-chrome' | 'all';
  grep: string;
  workers: number;
  headless: boolean;
}

export class ExecutionService {
  constructor(private readonly client: BaseApiClient) {}

  stage(payload: StagingRequest) {
    return this.client.send('POST', '/api/executions', { data: payload });
  }
}
