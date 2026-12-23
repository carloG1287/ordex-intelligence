import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readHealth } from '../apps/web/app/health.ts';
import { environment } from '../apps/api/src/environment.ts';

test('only valid application configuration is accepted', () => {
  assert.equal(environment.safeParse({ DATABASE_URL: 'https://example.test' }).success, false);
  const config = { DATABASE_URL: 'postgresql://postgres:5432/ordex_bi_demo' };
  assert.equal(environment.safeParse({ ...config, API_PORT: -2 }).success, false);
  assert.equal(environment.parse(config).API_HOST, '127.0.0.1');
});
test('web distinguishes a failed API, failed database and bad responses', async (t) => {
  const checkedAt = '2026-12-22T12:00:00.000Z';
  const ok = { status: 'ok', database: 'up', checkedAt };
  const failed = { status: 'unavailable', database: 'down', checkedAt };
  const stub = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline');
  });
  assert.equal(await readHealth(), null);
  for (const [status, value, expected] of [
    [200, ok, ok],
    [503, failed, failed],
    [200, failed, null],
    [200, {}, null],
  ]) {
    stub.mock.mockImplementation(async () => ({ status, json: async () => value }));
    assert.deepEqual(await readHealth(), expected);
  }
});
