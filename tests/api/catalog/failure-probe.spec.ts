import { test, expect } from '../../../src/fixtures/api.fixture';

if (process.env.TESTMATE_FAILURE_PROBE === '1') {
  test('FW-006 retains sanitized HTTP evidence on failure', async ({ demoApi, cleanup }) => {
    const path = '/api/items/' + crypto.randomUUID();
    const response = await demoApi.send('POST', path, {
      data: { quantity: 1, password: process.env.TESTMATE_CANARY },
      headers: { authorization: 'Bearer ' + process.env.TESTMATE_CANARY }
    });
    cleanup.register(async () => {
      await demoApi.send('DELETE', path);
    });
    expect(response.status()).toBe(400);
  });
}
