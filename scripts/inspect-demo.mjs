import { readFileSync } from 'node:fs';
import { Blob } from 'node:buffer';
import { PGlite } from '@electric-sql/pglite';
const file = new URL('../.local/ordex-demo.pglite.tar.gz', import.meta.url);
const db = new PGlite({ database: 'ordex_bi_demo', loadDataDir: new Blob([readFileSync(file)]) });
try {
  await db.exec('SET ROLE ordex_demo; SET default_transaction_read_only = on');
  const counts = await db.query(`
 SELECT (SELECT count(*) FROM "Branch") AS branches,
 (SELECT count(*) FROM "Customer") AS customers,
 (SELECT count(*) FROM "Financing") AS financings,
 (SELECT count(*) FROM "Installment") AS installments,
 (SELECT count(*) FROM "Payment") AS payments,
 (SELECT count(*) FROM "PaymentAllocation") AS allocations`);
  console.table(counts.rows);
} finally {
  await db.close();
}
