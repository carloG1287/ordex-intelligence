import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const Decimal = Prisma.Decimal;
export type Amount = Prisma.Decimal;
export const zone = 'America/Caracas';
export const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
export const moneyPattern = /^(?!0\.00$)(?:0|[1-9]\d{0,11})\.\d{2}$/;
export const datePattern = /^20\d\d-\d\d-\d\d$/;
export const zero = new Decimal(0);
export const iso = (date: Date) => date.toISOString().slice(0, 10);
export const day = (date: string) => new Date(date + 'T00:00:00.000Z');
export const businessDate = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

export function addDays(date: string, n: number) {
  const d = day(date);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}

// Always anchor to the original day to avoid drift after February.
export function addMonths(date: string, n: number) {
  const d = day(date);
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0));
  end.setUTCDate(Math.min(d.getUTCDate(), end.getUTCDate()));
  return iso(end);
}

export function schedule(principal: string, term: number, firstDueOn: string) {
  if (!moneyPattern.test(principal) || !Number.isInteger(term) || term < 1 || term > 120)
    throw new BadRequestException('Capital o plazo inválido');
  const cents = BigInt(principal.replace('.', ''));
  const count = BigInt(term);
  if (cents < count)
    throw new UnprocessableEntityException('El capital no permite cuotas positivas');
  const base = cents / count;
  const extra = cents % count;
  return Array.from({ length: term }, (_, index) => ({
    number: index + 1,
    dueOn: day(addMonths(firstDueOn, index)),
    amount: new Decimal((base + (BigInt(index) >= count - extra ? 1n : 0n)).toString()).div(100),
  }));
}

export const ratio = (part: Amount, total: Amount, scale = 1) =>
  total.isZero() ? null : part.mul(scale).div(total).toFixed(2);
export const variation = (value: Amount, previous: Amount) =>
  ratio(value.minus(previous), previous.abs(), 100);

export function period(input: { asOfDate?: string; startDate?: string; endDate?: string }) {
  const asOfDate = input.asOfDate ?? input.endDate ?? businessDate();
  const endDate = input.endDate ?? asOfDate;
  const startDate = input.startDate ?? addMonths(endDate.slice(0, 7) + '-01', -11);
  const span = (day(endDate).getTime() - day(startDate).getTime()) / 86400000 + 1;
  if (startDate > endDate || endDate > asOfDate || span > 3660)
    throw new BadRequestException('Período inválido o superior a 3660 días');
  const wholeMonths = startDate.endsWith('-01') && addDays(endDate, 1).endsWith('-01');
  const monthCount =
    (day(endDate).getUTCFullYear() - day(startDate).getUTCFullYear()) * 12 +
    day(endDate).getUTCMonth() -
    day(startDate).getUTCMonth() +
    1;
  return {
    asOfDate,
    startDate,
    endDate,
    previousStart: wholeMonths ? addMonths(startDate, -monthCount) : addDays(startDate, -span),
    previousEnd: addDays(startDate, -1),
  };
}

export function serialize(value: unknown, key = ''): unknown {
  if (Decimal.isDecimal(value)) return value.toFixed(2);
  if (value instanceof Date) return key.endsWith('On') ? iso(value) : value.toISOString();
  if (Array.isArray(value)) return value.map((v) => serialize(v));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serialize(v, k)]));
  return value;
}
