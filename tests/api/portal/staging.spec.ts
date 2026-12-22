import { test, expect } from '../../../src/fixtures/api.fixture';
import { validateStagedExecution } from '../../../src/api/schemas/staged-execution';
import { stagingRequest } from '../../../src/data/factories/staging';
import * as allure from 'allure-js-commons';

test.describe('Portal request validation', { tag: ['@api', '@regression'] }, () => {
  test.beforeEach(async () => {
    await allure.epic('TestMate');
    await allure.feature('Execution API');
    await allure.story('Stage a request without queueing a job');
  });

  test('API-001 prepares a validated runner command', { tag: '@smoke' }, async ({ executions }) => {
    await allure.severity('critical');
    const request = stagingRequest();
    const response = await executions.stage(request);
    expect(response.status()).toBe(202);
    const body = await response.json();
    expect(validateStagedExecution(body), JSON.stringify(validateStagedExecution.errors)).toBe(true);
    expect(body.executionId).toBe(request.executionId);
    expect(body.request).toEqual(request);
    expect(body.runner.args).toEqual(
      expect.arrayContaining([
        '--portal',
        '--execution-id=' + request.executionId,
        '--project=chromium',
        '--grep=@smoke'
      ])
    );
  });

  for (const workers of [0, 9]) {
    test(
      (workers === 0 ? 'API-002' : 'API-003') + ' rejects worker count ' + workers,
      { tag: '@negative' },
      async ({ executions }) => {
        const response = await executions.stage(stagingRequest({ workers }));
        expect(response.status()).toBe(400);
        expect(await response.json()).toMatchObject({ error: expect.stringMatching(/workers/i) });
      }
    );
  }
});
