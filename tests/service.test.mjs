import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { service, privateMode } from '../apps/web/app/service.ts';

test('never falls back to a private API for a hosted or incomplete demo', () => {
  const token = randomBytes(32).toString('hex');
  const base = 'https://api-bi.ordex.lat/api/v1';
  const config = {
    NETLIFY: 'true',
    PUBLIC_DEMO_MODE: 'true',
    DEMO_API_TOKEN: token,
    API_BASE_URL: base,
  };
  const publicService = service(config);
  assert.equal(publicService.base, base);
  assert.ok(publicService.headers.get('authorization') === 'Bearer ' + token);
  for (const env of [
    { NETLIFY: 'true' },
    { PUBLIC_DEMO_MODE: 'invalid' },
    { ...config, PUBLIC_DEMO_MODE: 'false' },
    { ...config, DEMO_API_TOKEN: undefined },
    { ...config, API_BASE_URL: base + '/' },
    { ...config, API_BASE_URL: 'http://api:4100' },
    { ...config, API_BASE_URL: 'https://untrusted.example' },
  ]) {
    assert.equal(privateMode(env), false);
    assert.ok(service(env) === null);
  }
  assert.equal(service({ API_ORIGIN: 'https://untrusted.example' }), null);
  const internal = service({ API_ORIGIN: 'http://api:4100' });
  assert.equal(internal.base, 'http://api:4100/api/v1');
  assert.ok(!internal.headers.has('authorization'));
});

test('Caddy and Next agree on the exact GET paths', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const caddy = read('infrastructure/caddy/Caddyfile.proposed');
  assert.match(caddy, /method GET\s+path /);
  const allowed = caddy
    .match(/\bpath ([^\n]+)/)[1]
    .trim()
    .split(' ')
    .sort();
  const source = read('apps/web/app/consulta/[resource]/route.ts')
    .split('const routes:')[1]
    .split('};')[0];
  const paths = [...source.matchAll(/: '([^']+)'/g)].map((m) => '/api/v1/' + m[1]).sort();
  assert.equal(paths.length, 11);
  assert.deepEqual(paths, allowed);
});
