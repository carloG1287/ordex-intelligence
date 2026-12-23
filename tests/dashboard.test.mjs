import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  money,
  percent,
  concentration,
  upcoming,
  cents,
  localDay,
  incomplete,
  periodLabel,
  validDay,
} from '../apps/web/app/dashboard/format.ts';
import { contracts } from '../apps/web/app/dashboard/contracts.ts';

test('USD formatting preserves cents beyond safe integer range and negative flows', () => {
  assert.equal(money('9007199254740993.05'), '$9.007.199.254.740.993,05');
  assert.equal(money('-1234.50'), '−$1.234,50');
  assert.equal(money('0.00'), '$0,00');
  assert.equal(percent(null), '—');
  assert.equal(percent('0.00'), '0,00 %');
});
test('aging reconciles exactly and concentration uses overdue as denominator', () => {
  const balances = ['246294.57', '17901.67', '14370.08', '16466.03', '84523.62'].map(cents);
  assert.equal(
    balances.reduce((a, b) => a + b),
    cents('379555.97'),
  );
  assert.equal(
    balances.slice(1).reduce((a, b) => a + b),
    cents('133261.40'),
  );
  assert.equal(
    concentration('84523.62', '133261.40'),
    'El 63,43 % del saldo vencido supera los 90 días.',
  );
  assert.match(concentration('1.00', '32.00'), /3,13 %/);
  assert.match(concentration('0.00', '0.00'), /No hay/);
});
test('upcoming is based on the aggregate count and amount', () => {
  assert.equal(upcoming(310, '49741.94'), '310 cuotas por $49.741,94 en los próximos 30 días.');
  assert.match(upcoming(0, '0.00'), /No hay/);
  assert.match(upcoming(1, '1.00'), /^1 cuota por/);
});
test('commercial time, leap years and partial periods', () => {
  assert.equal(localDay('2026-12-23T03:59:59Z'), '2026-12-22');
  assert.equal(localDay('2026-12-23T04:00:00Z'), '2026-12-23');
  assert.equal(incomplete('2024-02-29'), false);
  assert.equal(incomplete('2026-12-22'), true);
  assert.equal(validDay('2025-02-29'), false);
  assert.equal(validDay('2024-02-29'), true);
  assert.equal(periodLabel('2026-01-01', '2026-12-22'), '1 ene – 22 dic 2026');
});
test('invalid payloads cannot masquerade as empty portfolios', () => {
  assert.equal(
    contracts.aging.safeParse({ asOfDate: '2026-12-22', outstanding: '0.00', data: [] }).success,
    false,
  );
  assert.equal(contracts.summary.safeParse({ principal: 0 }).success, false);
});
test('only documented read routes can be used by the web adapter', () => {
  const spec = JSON.parse(readFileSync(new URL('../docs/openapi.json', import.meta.url), 'utf8'));
  for (const name of [
    'branches',
    'dashboard/summary',
    'analytics/aging',
    'dashboard/branches',
    'analytics/trends',
    'dashboard/recent-payments',
    'customers',
    'payments',
    'financings',
    'installments',
    'installments/upcoming',
  ]) {
    const op = spec.paths['/api/v1/' + name].get;
    assert.ok(op.parameters.some((p) => p.name === 'asOfDate'));
    assert.ok(op.parameters.some((p) => p.name === 'branchId'));
    assert.ok(op.responses['200'].content['application/json']);
  }
});
