import { test, expect } from '../../../src/fixtures/api.fixture';
import { randomUUID } from 'node:crypto';
import * as allure from 'allure-js-commons';

test.describe('Local catalog', { tag: ['@local', '@api', '@regression'] }, () => {
  test.beforeEach(async () => {
    await allure.feature('Catalog');
    await allure.story('Item lifecycle');
  });
  test('API-004 creates and reads an isolated item', async ({ demoApi, cleanup }) => {
    const path = '/api/items/' + randomUUID();
    const response = await demoApi.send('POST', path, {
      data: { quantity: 1, customer: { email: 'synthetic-private-field' } }
    });
    cleanup.register(async () => {
      expect((await demoApi.send('DELETE', path)).ok()).toBe(true);
    });
    expect(response.status()).toBe(201);
    expect(await (await demoApi.send('GET', path)).json()).toEqual({ available: true });
  });
  test(
    'API-005 keeps evidence for HTTP and transport failures',
    { tag: '@negative' },
    async ({ demoApi }, info) => {
      expect((await demoApi.send('GET', '/missing')).status()).toBe(404);
      await expect(demoApi.send('GET', '/disconnect')).rejects.toThrow('transport failed');
      expect(info.attachments.filter((a) => a.name.startsWith('HTTP '))).toHaveLength(2);
    }
  );
});
