// Executed inside the compiled API. No migrations, fixture loading or mutations.
import assert from 'node:assert/strict';
import { Prisma, PrismaClient } from '@prisma/client';
import { snapshotQuery } from '../dist/metrics.js';
import { ledger } from '../dist/ledger.js';

const date = '2026-12-22';
const db = new PrismaClient();
async function read(path) {
  const res = await fetch('http://127.0.0.1:4100/api/v1/' + path + '?asOfDate=' + date, {
    signal: globalThis.AbortSignal.timeout(10000),
  });
  assert.equal(res.status, 200, path);
  return res.json();
}
const sum = (rows, field) =>
  rows.reduce((total, row) => total.plus(row[field]), new Prisma.Decimal(0)).toFixed(2);

async function check(tx) {
  await tx.$executeRaw`SET TRANSACTION READ ONLY`;
  const [target] = await tx.$queryRaw`SELECT current_database() AS db,current_user AS role`;
  assert.deepEqual(target, { db: 'ordex_bi_demo', role: 'ordex_demo' });
  // Independent of the API ledger: use stored state on the original fixture and
  // correlate one sum per installment to prevent any accidental multiplication.
  const [expected] = await tx.$queryRaw`
 WITH open_items AS (
 SELECT i."dueOn", i.amount - COALESCE((
 SELECT sum(a.amount) FROM "PaymentAllocation" a JOIN "Payment" p ON p.id=a."paymentId"
 WHERE a."installmentId"=i.id AND p."paidAt" < TIMESTAMPTZ '2026-12-23 04:00Z'
 AND (p."reversedAt" IS NULL OR p."reversedAt">=TIMESTAMPTZ '2026-12-23 04:00Z')
 ),0) AS balance FROM "Installment" i
 ) SELECT
 (SELECT count(*)::int FROM "Customer") AS "totalCustomers",
 (SELECT count(*)::int FROM "Financing") AS "financingCount",
 (SELECT count(*)::int FROM "Payment") AS "paymentCount",
 (SELECT count(*)::int FROM "PaymentAllocation") AS allocations,
 (SELECT count(*)::int FROM "Financing" WHERE status='ACTIVE') AS "activeFinancings",
 (SELECT count(*)::int FROM "Financing" WHERE status='SETTLED') AS "settledFinancings",
 (SELECT sum(principal)::text FROM "Financing") AS principal,
 (SELECT sum(amount)::text FROM "Payment" WHERE "reversedAt" IS NULL) AS collected,
 count(*)::int AS "installmentCount", sum(balance)::numeric(20,2)::text AS outstanding,
 (sum(balance) FILTER(WHERE "dueOn" < DATE '2026-12-22'))::numeric(20,2)::text AS overdue
 FROM open_items`;
  const summary = await read('dashboard/summary');
  for (const [name, value] of Object.entries(expected)) {
    if (name !== 'allocations') assert.equal(summary[name], value, name);
  }
  assert.deepEqual(
    { ...expected, overdue: undefined },
    {
      totalCustomers: 500,
      financingCount: 700,
      paymentCount: 2781,
      allocations: 2781,
      activeFinancings: 473,
      settledFinancings: 227,
      principal: '907415.50',
      collected: '527859.53',
      installmentCount: 5244,
      outstanding: '379555.97',
      overdue: undefined,
    },
  );
  const aging = await read('analytics/aging');
  assert.equal(sum(aging.data, 'outstanding'), summary.outstanding);
  assert.equal(sum(aging.data.slice(1), 'outstanding'), summary.overdue);
  const branches = await read('dashboard/branches');
  for (const field of ['principal', 'collected', 'overdue', 'outstanding'])
    assert.equal(sum(branches.data, field), summary[field]);
  const series = await read('analytics/trends');
  assert.equal(series.data.length, 12);
  assert.equal(sum(series.data, 'net'), summary.collected);
  assert.equal(sum(series.data, 'placed'), summary.principal);
  console.log(
    JSON.stringify({
      summary,
      aging,
      branches: branches.data.length,
      months: series.data.length,
      verified: true,
    }),
  );
  const [loan] = await tx.$queryRaw`SELECT id FROM "Financing" ORDER BY code LIMIT 1`;
  const plans = {
    summary: snapshotQuery({ asOfDate: date }),
    aging: Prisma.sql`${ledger({ asOfDate: date })} SELECT width_bucket(age,ARRAY[1,31,61,91]),count(DISTINCT "customerId"),sum(outstanding) FROM dues WHERE outstanding>0 GROUP BY 1`,
    installments: Prisma.sql`${ledger({ asOfDate: date }, { financingId: loan.id })} SELECT * FROM dues ORDER BY "dueOn"`,
  };
  for (const [name, statement] of Object.entries(plans)) {
    const [result] = await tx.$queryRaw`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${statement}`;
    const plan = result['QUERY PLAN'][0];
    const indexes = new Set(),
      sequential = new Set();
    function visit(node) {
      if (node['Index Name']) indexes.add(node['Index Name']);
      if (node['Node Type'] === 'Seq Scan') sequential.add(node['Relation Name']);
      for (const child of node.Plans ?? []) visit(child);
    }
    visit(plan.Plan);
    console.log(
      JSON.stringify({
        name,
        executionMs: plan['Execution Time'],
        hits: plan.Plan['Shared Hit Blocks'],
        reads: plan.Plan['Shared Read Blocks'],
        indexes: [...indexes],
        sequential: [...sequential],
      }),
    );
  }
}
try {
  await db.$transaction(check, { timeout: 30000, isolationLevel: 'RepeatableRead' });
} finally {
  await db.$disconnect();
}
