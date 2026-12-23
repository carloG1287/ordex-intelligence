import { service } from '../../service';
import type { NextRequest } from 'next/server';
import { contracts, type Resource } from '../../dashboard/contracts';
import { branchPattern, validDay } from '../../dashboard/format';

const routes: Record<Resource, string> = {
  branches: 'branches',
  summary: 'dashboard/summary',
  aging: 'analytics/aging',
  performance: 'dashboard/branches',
  trends: 'analytics/trends',
  recent: 'dashboard/recent-payments',
  customers: 'customers',
  financings: 'financings',
  payments: 'payments',
  installments: 'installments',
  upcoming: 'installments/upcoming',
};
const lists = ['customers', 'financings', 'installments', 'payments', 'upcoming'];
const error = (status: number) => Response.json({ error: 'Consulta no disponible' }, { status });
export async function GET(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (!Object.hasOwn(routes, resource)) return error(404);
  const key = resource as Resource;
  const input = req.nextUrl.searchParams;
  const asOfDate = input.get('asOfDate') ?? '';
  const branch = input.get('branchId');
  const list = lists.includes(key);
  const allowed = [
    'asOfDate',
    ...(key === 'branches' ? [] : ['branchId']),
    ...(list ? ['page', 'q'] : []),
  ];
  if (
    !validDay(asOfDate) ||
    (branch !== null && !branchPattern.test(branch)) ||
    [...input.keys()].some((k) => !allowed.includes(k) || input.getAll(k).length !== 1)
  )
    return error(400);
  const query = new URLSearchParams(input);
  if (list) {
    const page = input.get('page') ?? '1';
    if (!/^[1-9][0-9]{0,4}$/.test(page) || (input.get('q')?.length ?? 0) > 100) return error(400);
    query.set('limit', '10');
    if (key === 'upcoming') {
      const until = new Date(asOfDate);
      until.setUTCDate(until.getUTCDate() + 29);
      query.set('endDate', until.toISOString().slice(0, 10));
    }
  }
  if (key === 'branches') {
    query.set('limit', '100');
    query.set('sortBy', 'code');
  }
  if (key === 'recent') query.set('limit', '5');
  if (key === 'trends') query.set('granularity', 'month');
  const api = service();
  if (!api) return error(503);
  try {
    const res = await fetch(api.base + '/' + routes[key] + '?' + query, {
      headers: api.headers,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(9000)]),
    });
    if (!res.ok) return error(res.status === 429 ? 429 : 502);
    const data = contracts[key].parse(await res.json());
    if (data.asOfDate !== asOfDate) return error(502);
    return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return error(502);
  }
}
