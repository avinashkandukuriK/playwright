import { randomUUID } from 'node:crypto';
import type { StagingRequest } from '../../api/services/executions';

export function stagingRequest(overrides: Partial<StagingRequest> = {}): StagingRequest {
  return {
    executionId: 'contract-' + randomUUID(),
    environment: 'qa',
    project: 'chromium',
    workers: 2,
    headless: true,
    grep: '@smoke',
    ...overrides
  };
}
