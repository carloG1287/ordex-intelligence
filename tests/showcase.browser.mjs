import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';

const output = '.local/showcase';
await mkdir(output, { recursive: true });
const port = 3152;
const origin = 'http://127.0.0.1:' + port;
const token = randomBytes(32).toString('hex');
const cwd = new URL('../apps/web/', import.meta.url);
const next = createRequire(new URL('package.json', cwd)).resolve('next/dist/bin/next');
// Use a deliberately invalid upstream so this check never contacts a public host.
const child = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], {
  cwd,
  env: {
    ...process.env,
    PUBLIC_DEMO_MODE: 'true',
    DEMO_API_TOKEN: token,
    API_BASE_URL: 'https://invalid.example/api/v1',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let ready = false;
child.stdout.on('data', (b) => {
  if (b.toString().includes('Ready in')) ready = true;
});
let browser;
try {
  for (let n = 0; !ready && n < 150 && child.exitCode === null; n++) await wait(200);
  assert.ok(ready, 'Isolated Next server failed to start');
  browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  let checked = 0;
  const check = (bytes) => {
    for (const value of [
      token,
      'DEMO_API_TOKEN',
      'api-bi.ordex.lat',
      'http://api:4100',
      'PRIVATE_WRITE_KEY',
      'DATABASE_URL',
    ])
      if (bytes.includes(value)) errors.push('Unexpected server value in client response');
  };
  page.on('pageerror', () => errors.push('Page error'));
  // Inspect each body before Chromium can evict it on the next navigation.
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (
      !request.url().startsWith(origin + '/') ||
      request.headers().authorization ||
      request.method() !== 'GET'
    ) {
      errors.push('Unexpected request');
      return route.abort();
    }
    const response = await route.fetch({ maxRedirects: 0 });
    check(await response.body());
    checked++;
    await route.fulfill({ response });
  });
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 940 });
    for (const path of ['/', '/architecture']) {
      const res = await page.goto(origin + path, { waitUntil: 'networkidle' });
      assert.equal(res.status(), 200);
      assert.ok(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
        ),
        path + ' overflow ' + width,
      );
      if ([1440, 390].includes(width))
        await page.screenshot({
          path: output + '/' + (path === '/' ? 'home' : 'architecture') + '-' + width + '.png',
          fullPage: true,
        });
      if (path === '/') {
        await page.getByRole('button', { name: 'Vista oscura' }).click();
        await page.locator('img[src="/dashboard-dark.png"]').waitFor();
        await page.waitForFunction(() => globalThis.document.querySelector('img').naturalWidth > 0);
        await page.getByRole('button', { name: 'Vista clara' }).click();
        await page.waitForFunction(() => globalThis.document.querySelector('img').naturalWidth > 0);
      }
    }
  }
  await page.goto(origin + '/', { waitUntil: 'networkidle' });
  await page.getByText('Arquitectura del proyecto', { exact: true }).click();
  await page.waitForURL(origin + '/architecture', { waitUntil: 'networkidle' });
  await page.getByText('Explorar demostración').click();
  await page.waitForURL(origin + '/dashboard');
  await page.getByText('No se pudo obtener la información.').first().waitFor();
  assert.equal(await page.locator('a[href="/estado"]').count(), 0);
  assert.equal(await page.locator('.amount').count(), 0);
  for (const path of [
    '/estado',
    '/docs',
    '/docs-json',
    '/docs-yaml',
    '/.env',
    '/api/v1/health',
    '/consulta/health?asOfDate=2026-12-22',
  ]) {
    const response = await page.request.get(origin + path);
    assert.equal(response.status(), 404, path);
    assert.ok(!(await response.text()).includes('Estado del sistema'));
    check(await response.body());
  }
  const endpoint = origin + '/consulta/payments?asOfDate=2026-12-22';
  assert.equal((await page.request.get(endpoint)).status(), 503);
  for (const method of ['POST', 'PATCH', 'DELETE', 'PUT'])
    assert.equal((await page.request.fetch(endpoint, { method })).status(), 405);
  assert.ok(checked > 0);
  const dir = new URL('.next/static/', cwd);
  const files = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const file of files)
    if (file.isFile()) {
      assert.ok(!file.name.endsWith('.map'));
      check(await readFile(file.parentPath + '/' + file.name));
    }
  assert.deepEqual(errors, []);
  console.log(
    'Showcase, preview, navigation, private routes, fail-closed mode and client resources verified',
    checked,
    'responses',
    files.filter((f) => f.isFile()).length,
    'files',
  );
} finally {
  child.kill('SIGTERM');
  await browser?.close();
}
