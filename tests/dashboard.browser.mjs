import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.DASHBOARD_ORIGIN ?? 'http://127.0.0.1:3100';
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const output = '.local/dashboard-tests';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage({
    viewport: { width: 1586, height: 992 },
    reducedMotion: 'reduce',
    locale: 'es-VE',
  });
  const issues = [];
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('request', (req) => {
    if (req.url().startsWith(origin + '/consulta/') && req.method() !== 'GET')
      issues.push('Unexpected mutation');
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const locator = (s) => page.locator(s);
  const open = async (path = '/dashboard') => {
    const response = await page.goto(origin + path, { timeout: 90000 });
    assert.equal(response.status(), 200);
  };
  async function ready() {
    await locator('.amount').first().waitFor({ timeout: 60000 });
    await locator('.insights p').first().waitFor();
    await locator('.branch-row').first().waitFor();
    await locator('.section-card tbody td').first().waitFor({ state: 'attached' });
    await locator('.lines svg').first().waitFor();
    await page.evaluate(() => globalThis.document.fonts.ready);
  }
  async function checkLayout() {
    const issues = await page.evaluate(() => {
      const failures = [];
      if (globalThis.document.documentElement.scrollWidth > globalThis.innerWidth)
        failures.push('page overflow');
      for (const el of globalThis.document.querySelectorAll(
        '.amount,.legend button,.branch-row,.cards,.sidebar,.top,.heading,.insights,.section-card',
      )) {
        if (el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          failures.push(el.className + ' overflow ' + el.scrollWidth + '/' + el.clientWidth);
      }
      return failures;
    });
    assert.deepEqual(
      issues,
      [],
      String(page.viewportSize().width) + 'px ' + JSON.stringify(issues),
    );
  }
  async function shot(width, height, file, fullPage = false) {
    await page.setViewportSize({ width, height });
    await page.mouse.move(0, 0);
    await page.waitForTimeout(310);
    await checkLayout();
    if (!fullPage && width >= 1366)
      assert.ok(
        await locator('.insights').evaluate(
          (el) => el.getBoundingClientRect().bottom <= globalThis.innerHeight,
        ),
      );
    await page.screenshot({ path: output + '/' + file + '.png', animations: 'disabled', fullPage });
    console.log('Captured', file, width, height);
  }
  const gate = Promise.withResolvers();
  await page.route(
    '**/consulta/summary?*',
    async (route) => {
      await gate.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await open();
  try {
    await locator('[data-slot=skeleton]').first().waitFor();
    assert.equal(await locator('.cards .kpi').count(), 4);
    assert.equal(await locator('.amount').count(), 0);
  } finally {
    gate.resolve();
  }
  await ready();
  const values = ['$907.415,50', '$527.859,53', '$379.555,97', '$133.261,40'];
  assert.deepEqual(await locator('.amount').allTextContents(), values);
  assert.deepEqual(await locator('.kpi p').allTextContents(), [
    '700 financiamientos',
    '58,17 % recuperado',
    '473 contratos activos',
    '35,11 % de morosidad',
  ]);
  assert.deepEqual(await locator('.legend strong').allTextContents(), [
    '$246.294,57',
    '$17.901,67',
    '$14.370,08',
    '$16.466,03',
    '$84.523,62',
  ]);
  assert.deepEqual(await locator('.branch-row strong').allTextContents(), [
    '78,44 %',
    '79,16 %',
    '79,08 %',
    '80,13 %',
    '81,26 %',
  ]);
  assert.equal(await locator('.branch-row:has(.best) span').first().textContent(), 'El Parque');
  assert.deepEqual(await locator('.insights p').allTextContents(), [
    'El 63,43 % del saldo vencido supera los 90 días.',
    '310 cuotas por $49.741,94 en los próximos 30 días.',
  ]);
  assert.equal(await locator('details tbody tr').count(), 12);
  assert.equal(await locator('.lower article:nth-child(2) tbody tr').count(), 5);
  await page
    .getByText(/Último mes incompleto/)
    .first()
    .waitFor();
  console.log('Reference values, period, trends and receipts verified');
  await shot(1586, 992, 'dashboard');
  await shot(1586, 992, 'dashboard-completo', true);
  await shot(1366, 768, 'dashboard-1366');
  for (const width of [1301, 1101, 1024, 901, 768, 601, 420, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(150);
    await checkLayout();
  }
  await shot(390, 844, 'dashboard-movil');
  await shot(390, 844, 'dashboard-movil-completo', true);
  await button('Abrir menú').focus();
  await page.keyboard.press('Enter');
  await locator('.drawer[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await locator('.drawer[open]').count(), 0);
  await page.setViewportSize({ width: 1586, height: 992 });
  await button('Modo oscuro').click();
  await page.reload();
  await ready();
  await locator('.dashboard.dark').waitFor();
  await shot(1586, 992, 'dashboard-oscuro');
  await button('Modo claro').click();
  await button('Contraer menú').click();
  await checkLayout();
  await button('Expandir menú').click();
  await locator('.legend button').first().focus();
  assert.equal(await locator('.center strong').textContent(), '64,89 %');
  await page.keyboard.press('Escape');
  assert.equal(await locator('.center strong').textContent(), '35,11 %');
  const select = page.getByLabel('Sucursal', { exact: true });
  await select.selectOption({ label: 'Centro' });
  await page.getByText('$77.285,24', { exact: true }).first().waitFor();
  await ready();
  assert.equal(await locator('.branch-row').count(), 1);
  const url = new URL(page.url());
  assert.ok(url.searchParams.has('branchId'));
  assert.equal(url.searchParams.get('asOfDate'), '2026-12-22');
  await page.reload();
  await ready();
  assert.equal(await locator('.amount').nth(2).textContent(), '$77.285,24');
  await locator('.date-trigger').click();
  await page.keyboard.press('Escape');
  assert.equal(await locator('dialog[open]').count(), 0);
  const changeDate = async (date) => {
    await locator('.date-trigger').click();
    await locator('#cutoff').fill(date);
    await button('Aplicar').click();
    await page.waitForURL('**/*asOfDate=' + date + '*');
  };
  await changeDate('2026-06-30');
  await ready();
  assert.notEqual(await locator('.amount').nth(2).textContent(), '$77.285,24');
  assert.equal(await locator('.branch-row').count(), 1);
  await changeDate('2024-01-01');
  await page.getByText('Sin saldo pendiente al corte.').waitFor();
  assert.equal(await locator('.kpi p').nth(1).textContent(), '— Sin capital financiado');
  assert.equal(await locator('.kpi p').nth(3).textContent(), '— Sin saldo pendiente');
  await page.getByText('No hay saldo vencido al corte.').waitFor();
  await button('Restablecer filtros').click();
  await ready();
  assert.deepEqual(await locator('.amount').allTextContents(), values);
  console.log('Menu, keyboard, theme, URL, filters, empty results and null ratios verified');
  await button('Próximos vencimientos').click();
  await page.getByText(/310 registros/).waitFor();
  assert.equal(await page.getByRole('checkbox').isChecked(), true);
  await page.goBack();
  await ready();
  const nav = (name) => page.getByRole('link', { name, exact: true }).click();
  await nav('Analítica');
  await locator('.lines').waitFor();
  await page.getByText('Ver cifras mensuales').click();
  await locator('details[open] tbody').waitFor();
  await nav('Sucursales');
  await locator('.full table').waitFor();
  await locator('.branch-row').first().click();
  await ready();
  assert.equal(await locator('.amount').nth(2).textContent(), '$77.285,24');
  await button('Restablecer filtros').click();
  await ready();
  for (const name of ['Clientes', 'Financiamientos', 'Cuotas', 'Pagos']) {
    await nav(name);
    await locator('.records tbody').waitFor();
    assert.equal(await locator('.records tbody tr').count(), 10);
    await button('Página siguiente').click();
    await page.getByText(/Página 2 de/).waitFor();
    await checkLayout();
    if (name === 'Clientes') {
      await page.getByLabel('Buscar registros').fill('no-results-zzzzzzzz');
      await button('Buscar').click();
      await page.getByText('Sin resultados para este corte.').waitFor();
      await button('Limpiar').click();
      await locator('.records tbody').waitFor();
    }
    if (name === 'Cuotas') {
      await page.getByText('Próximos 30 días').click();
      await page.getByText(/310 registros/).waitFor();
    }
  }
  console.log('Read-only navigation, search, pagination and upcoming window verified');
  await page.route('**/consulta/aging?*', (route) => route.fulfill({ status: 502, json: {} }), {
    times: 1,
  });
  await open();
  await locator('.aging [role=alert]').waitFor();
  await locator('.amount').first().waitFor();
  assert.deepEqual(await locator('.amount').allTextContents(), values);
  await locator('.aging button').click();
  await ready();
  await locator('.donut').waitFor();
  await open('/estado');
  await page.getByText('Todos los servicios disponibles').waitFor();
  assert.equal(await page.getByText('En línea', { exact: true }).count(), 3);
  await button('Volver a comprobar').click();
  await page.waitForURL('**/estado*');
  await page.getByText('Todos los servicios disponibles').waitFor();
  for (const path of [
    '/consulta/summary?asOfDate=2026-02-30',
    '/consulta/summary?asOfDate=2026-12-22&url=foo',
    '/consulta/summary?asOfDate=2026-12-22&branchId=bad',
    '/consulta/summary?asOfDate=2026-12-22&asOfDate=2026-12-21',
  ]) {
    assert.equal((await page.request.get(origin + path)).status(), 400);
  }
  assert.equal(
    (await page.request.get(origin + '/consulta/unknown?asOfDate=2026-12-22')).status(),
    404,
  );
  assert.deepEqual(issues, []);
  console.log('Panel retry, health and restricted GET routes verified');
} finally {
  await browser.close();
}
