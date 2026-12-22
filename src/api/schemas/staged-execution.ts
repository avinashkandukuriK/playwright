import Ajv from 'ajv';

export const validateStagedExecution = new Ajv({ allErrors: true }).compile({
  type: 'object',
  required: ['executionId', 'status', 'receivedAt', 'request', 'runner', 'artifacts'],
  properties: {
    executionId: { type: 'string', minLength: 1 },
    status: { const: 'STAGED' },
    receivedAt: { type: 'string', minLength: 1 },
    request: { type: 'object' },
    runner: {
      type: 'object',
      required: ['args', 'command', 'workingDirectory'],
      properties: {
        args: { type: 'array', items: { type: 'string' } },
        command: { type: 'string' },
        workingDirectory: { const: '.' }
      }
    },
    artifacts: {
      type: 'object',
      required: ['events', 'results', 'htmlReport', 'testResults'],
      additionalProperties: { type: 'string' }
    }
  }
});
