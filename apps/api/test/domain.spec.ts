import {
  Decimal,
  schedule,
  addMonths,
  businessDate,
  ratio,
  variation,
  period,
} from '../src/domain';
import { PaymentAllocationsService } from '../src/payments';

describe('USD schedule', () => {
  test('puts the residual cent in the final installment', () =>
    expect(schedule('1000.00', 3, '2026-01-31').map((r) => r.amount.toFixed(2))).toEqual([
      '333.33',
      '333.33',
      '333.34',
    ]));
  test.each([
    ['0.02', 2],
    ['999999999999.99', 119],
    ['33.31', 7],
  ] as const)('reconciles %s', (p, n) => {
    const values = schedule(p, n, '2026-01-01').map((r) => r.amount);
    expect(Decimal.sum(...values).toFixed(2)).toBe(p);
    expect(
      Decimal.max(...values)
        .minus(Decimal.min(...values))
        .lte('0.01'),
    ).toBeTruthy();
  });
  test.each(['0.00', '0.01', '-0.50', '1.001', '1e1'])('rejects %s for three installments', (p) =>
    expect(() => schedule(p, 3, '2026-01-01')).toThrow(),
  );
  test('anchors to month end including leap years', () => {
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31');
  });
  test('Caracas retains the previous day until 04:00 UTC', () =>
    expect(businessDate(new Date('2026-12-23T03:59:59Z'))).toBe('2026-12-22'));
});
test('allocation covers successive open installments', () => {
  const parts = new PaymentAllocationsService().distribute(
    ['a', 'b', 'c'].map((id) => ({ id, balance: new Decimal('100') })),
    new Decimal('250'),
  );
  expect(parts.map((p) => p.amount.toFixed(2))).toEqual(['100.00', '100.00', '50.00']);
});
test('ratios, average, recovery, delinquency and change are decimal', () => {
  const x = new Decimal('100'),
    y = new Decimal('300');
  expect(ratio(x, y, 100)).toBe('33.33');
  expect(ratio(x, new Decimal(3))).toBe('33.33');
  expect(variation(x, y)).toBe('-66.67');
  expect(variation(x, new Decimal(0))).toBeNull();
  expect(ratio(x, new Decimal(0), 100)).toBeNull();
  expect(period({ startDate: '2024-03-01', endDate: '2024-03-31' }).previousStart).toBe(
    '2024-02-01',
  );
});
