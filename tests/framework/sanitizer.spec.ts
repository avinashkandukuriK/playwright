import { test, expect } from '@playwright/test';
import { safeBody, safeHeaders, safeUrl, bodyLimit } from '../../src/reporting/EvidenceSanitizer';
import { CleanupManager } from '../../src/data/cleanup/CleanupManager';

test('FW-001 removes sensitive fields and URL values', () => {
  const body = {
    request: {
      password: 'private',
      items: [{ email: 'private', quantity: 2 }],
      token: 'private',
      status: 'private'
    }
  };
  const clean = JSON.stringify(safeBody(body, 'application/json'));
  expect(clean).not.toContain('private');
  expect(clean).toContain('quantity');
  expect(safeHeaders({ authorization: 'private', cookie: 'private', 'x-api-key': 'private' })).toEqual({});
  expect(safeUrl('https://example.test/api/private?session=private')).not.toContain('private');
});
test('FW-002 bounds evidence and omits binary data', () => {
  expect(safeBody('x'.repeat(bodyLimit + 1), 'application/json')).toContain('exceeds');
  expect(safeBody(Buffer.alloc(5), 'image/png')).toContain('omitted');
  expect(safeBody('{', 'application/json')).toContain('unreadable');
});
test('FW-003 runs all cleanup actions in reverse order after errors', async () => {
  const cleanup = new CleanupManager();
  const order: number[] = [];
  cleanup.register(() => {
    order.push(1);
  });
  cleanup.register(() => {
    order.push(2);
    throw new Error('expected');
  });
  await expect(cleanup.run()).rejects.toThrow('cleanup failed');
  expect(order).toEqual([2, 1]);
});
