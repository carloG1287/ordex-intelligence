const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const datePattern = /^20\d{2}-\d{2}-\d{2}$/;
export const branchPattern = /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export function validDay(day: string) {
  return (
    datePattern.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  );
}

export function shortDate(day: string, year = true) {
  const [y, m, d] = day.split('-');
  return Number(d) + ' ' + months[Number(m) - 1] + (year ? ' ' + y : '');
}
export function periodLabel(start: string, end: string) {
  return shortDate(start, start.slice(0, 4) !== end.slice(0, 4)) + ' – ' + shortDate(end);
}
export function localDay(timestamp: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(timestamp));
}
export function incomplete(day: string) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.getUTCDate() !== 1;
}
export const monthLabel = (date: string) =>
  months[Number(date.slice(5, 7)) - 1] + ' ' + date.slice(2, 4);
export const cents = (value: string) => BigInt(value.replace('.', ''));
export const money = (amount: string) => {
  const [integer, fraction] = amount.split('.');
  const digits = integer!.replace(/^-/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (amount.startsWith('-') ? '−' : '') + '$' + digits + ',' + fraction;
};
export const percent = (value: string | null) =>
  value === null ? '—' : value.replace('.', ',') + ' %';
export function concentration(oldest: string, overdue: string) {
  const total = cents(overdue);
  if (total === 0n) return 'No hay saldo vencido al corte.';
  const points = (cents(oldest) * 10000n + total / 2n) / total;
  return (
    'El ' +
    points / 100n +
    ',' +
    String(points % 100n).padStart(2, '0') +
    ' % del saldo vencido supera los 90 días.'
  );
}
export function upcoming(count: number, amount: string) {
  if (!count) return 'No hay cuotas por vencer en los próximos 30 días.';
  return (
    count +
    (count === 1 ? ' cuota' : ' cuotas') +
    ' por ' +
    money(amount) +
    ' en los próximos 30 días.'
  );
}
