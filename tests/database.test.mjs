import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { seedConfig } from '../apps/api/prisma/seed-config.mjs';

const sql = (path) => readFileSync(new URL('../apps/api/prisma/' + path, import.meta.url), 'utf8');
const migration = sql('migrations/202612220001_initial/migration.sql');
const seed = sql('seed.sql');
const demo = {
  ALLOW_DEMO_SEED: 'yes',
  DEMO_SEED: '42307',
  DEMO_DATE: '2026-12-22',
  DATABASE_URL:
    'postgresql://ordex_demo:' +
    'a'.repeat(64) +
    '@postgres:5432/ordex_bi_demo?schema=public&connect_timeout=3&connection_limit=5',
};

test('seed requires explicit approval, pinned target, valid date and integer', () => {
  assert.deepEqual(seedConfig(demo), { seed: 42307, date: demo.DEMO_DATE });
  for (const bad of [
    { ALLOW_DEMO_SEED: 'no' },
    { DEMO_DATE: '2026-02-30' },
    { DEMO_SEED: '1.2' },
    { DATABASE_URL: demo.DATABASE_URL.replace('@postgres', '@another') },
    { DATABASE_URL: demo.DATABASE_URL.replace('bi_demo', 'db') },
  ])
    assert.throws(() => seedConfig({ ...demo, ...bad }));
});

async function populate(db, values = demo) {
  const { seed: value, date } = seedConfig(values);
  return db.transaction(async (tx) => {
    await tx.query(
      "SELECT set_config('ordex.seed',$1,true) AS seed,set_config('ordex.reference',$2,true) AS reference",
      [String(value), date],
    );
    await tx.exec(seed);
  });
}

test(
  'apply migration and prove accounting invariants on an isolated PostgreSQL database',
  { timeout: 120000 },
  async (t) => {
    const initial = new PGlite();
    await initial.exec('CREATE ROLE ordex_demo LOGIN;');
    await initial.exec('CREATE DATABASE ordex_bi_demo;');
    await initial.exec('SET ROLE ordex_demo');
    await assert.rejects(populate(initial), /Unexpected demo target/);
    const dump = await initial.dumpDataDir();
    await initial.close();
    const db = new PGlite({ loadDataDir: dump, database: 'ordex_bi_demo' });
    t.after(() => db.close());
    const row = async (query, params) => (await db.query(query, params)).rows[0];
    console.log(await row('show server_version'));
    await db.exec('GRANT USAGE, CREATE ON SCHEMA public TO ordex_demo; SET ROLE ordex_demo;');
    await db.exec(migration);
    await db.exec('RESET ROLE');
    await assert.rejects(populate(db), /Unexpected demo target/);
    await db.exec('SET ROLE ordex_demo');
    const signature = async () =>
      row(
        `SELECT md5(string_agg("id"::text||"principal"::text||"issuedOn"::text||"term"::text,',' ORDER BY "id")) AS hash FROM "Financing"`,
      );
    // Roll back one trial with another seed and a leap day, then verify repeatability.
    const trial = async (config) =>
      db.transaction(async (tx) => {
        const { seed: value, date } = seedConfig(config);
        await tx.query(
          "SELECT set_config('ordex.seed',$1,true) AS seed,set_config('ordex.reference',$2,true) AS reference",
          [String(value), date],
        );
        await tx.exec(seed);
        const result = (await tx.query('SELECT sum("principal") AS amount FROM "Financing"'))
          .rows[0].amount;
        await tx.rollback();
        return result;
      });
    const alternate = await trial({ ...demo, DEMO_SEED: '1', DEMO_DATE: '2024-02-29' });
    const expected = await trial(demo);
    assert.notEqual(String(expected), String(alternate));
    await populate(db);
    const before = await signature();
    await assert.rejects(populate(db), /must be empty/);
    assert.deepEqual(await signature(), before);
    const counts = await row(`SELECT
 (SELECT count(*)::int FROM "Role") roles,
 (SELECT count(*)::int FROM "User") users,
 (SELECT count(*)::int FROM "Branch") branches,
 (SELECT count(*)::int FROM "Customer") customers,
 (SELECT count(*)::int FROM "Financing") financings,
 (SELECT count(*)::int FROM "Installment") installments,
 (SELECT count(*)::int FROM "Payment") payments,
 (SELECT count(*)::int FROM "PaymentAllocation") allocations,
 (SELECT count(*)::int FROM "AuditLog") events,
 (SELECT count(DISTINCT date_trunc('month',"issuedOn"::timestamp))::int FROM "Financing") months,
 (SELECT count(DISTINCT date_trunc('month',"paidAt" AT TIME ZONE 'America/Caracas'))::int FROM "Payment") payment_months,
 (SELECT count(*)::int FROM "Financing" WHERE status='SETTLED') settled,
 (SELECT count(*)::int FROM "Financing" WHERE status='ACTIVE') active,
 (SELECT count(DISTINCT "customerId")::int FROM "Financing") borrowers,
 (SELECT sum(principal)::text FROM "Financing") principal,
 (SELECT sum(amount)::text FROM "Payment") paid`);
    console.log(counts);
    assert.equal(String(expected), counts.principal);
    for (const [key, n] of Object.entries({
      branches: 5,
      customers: 500,
      borrowers: 500,
      financings: 700,
      months: 12,
      payment_months: 12,
      roles: 4,
      users: 0,
      events: 1,
    }))
      assert.equal(counts[key], n);
    assert.ok(counts.active > 0 && counts.settled > 0 && counts.active + counts.settled === 700);
    assert.equal(counts.payments, counts.allocations);
    const balances = await row(
      `WITH due AS (
 SELECT i.*, i.amount-coalesce(sum(a.amount),0) balance
 FROM "Installment" i LEFT JOIN "PaymentAllocation" a ON a."installmentId"=i.id GROUP BY i.id
 ), checked AS (
 SELECT *, lag(balance) OVER (PARTITION BY "financingId" ORDER BY number) previous FROM due
 ) SELECT
 count(*) FILTER(WHERE balance>0 AND "dueOn"<$1::date)::int overdue,
 count(*) FILTER(WHERE balance>0 AND balance<amount)::int partial,
 count(*) FILTER(WHERE balance=0)::int full,
 count(*) FILTER(WHERE balance<0 OR (balance<amount AND previous>0))::int invalid
 FROM checked`,
      [demo.DEMO_DATE],
    );
    console.log(balances);
    assert.ok(balances.overdue > 0 && balances.partial > 0 && balances.full > 0);
    assert.equal(balances.invalid, 0);
    const violations = await row(`WITH schedule AS (
 SELECT "financingId",sum(amount) total,count(*) qty,max(amount)-min(amount) spread FROM "Installment" GROUP BY 1
 ), receipts AS (
 SELECT "financingId",sum(amount) paid FROM "Payment" GROUP BY 1
 ) SELECT count(*)::int n FROM "Financing" f
 LEFT JOIN schedule s ON f.id=s."financingId" LEFT JOIN receipts r ON f.id=r."financingId"
 WHERE f.principal IS DISTINCT FROM s.total OR f.term<>s.qty OR s.spread>0.01
 OR coalesce(r.paid,0)>f.principal OR (f.status='SETTLED')<>(coalesce(r.paid,0)=f.principal)`);
    assert.equal(violations.n, 0);
    const payments = await row(
      `SELECT count(*)::int n FROM "Payment" p JOIN "Financing" f ON f.id=p."financingId"
 WHERE p.amount IS DISTINCT FROM (SELECT sum(amount) FROM "PaymentAllocation" WHERE "paymentId"=p.id)
 OR (p."paidAt" AT TIME ZONE 'America/Caracas')::date NOT BETWEEN f."issuedOn" AND $1::date`,
      [demo.DEMO_DATE],
    );
    assert.equal(payments.n, 0);
    await assert.rejects(db.exec('UPDATE "Payment" SET amount=0'), /positive_payment/);
    await assert.rejects(
      db.exec(
        `UPDATE "PaymentAllocation" a SET "financingId"=(SELECT id FROM "Financing" WHERE id<>a."financingId" LIMIT 1)`,
      ),
      /foreign key/,
    );
    await assert.rejects(
      db.exec(`UPDATE "Payment" SET reference='duplicate'`),
      /unique constraint/,
    );
  },
);
