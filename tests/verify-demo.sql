-- Read-only acceptance test for the original demo fixture on the Compose service.
\set ON_ERROR_STOP on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';

SELECT current_database() = 'ordex_bi_demo' AND current_user = 'ordex_demo'
  AND current_schema() = 'public' AS target_ok \gset
\if :target_ok
\else
  DO $$ BEGIN RAISE EXCEPTION 'Unexpected demo connection'; END $$;
\endif

WITH counts AS (
  SELECT 'Role' AS entity, count(*) AS actual, 4 AS expected FROM "Role"
  UNION ALL SELECT 'User', count(*), 0 FROM "User"
  UNION ALL SELECT 'Branch', count(*), 5 FROM "Branch"
  UNION ALL SELECT 'Customer', count(*), 500 FROM "Customer"
  UNION ALL SELECT 'Financing', count(*), 700 FROM "Financing"
  UNION ALL SELECT 'Installment', count(*), 5244 FROM "Installment"
  UNION ALL SELECT 'Payment', count(*), 2781 FROM "Payment"
  UNION ALL SELECT 'PaymentAllocation', count(*), 2781 FROM "PaymentAllocation"
  UNION ALL SELECT 'AuditLog', count(*), 1 FROM "AuditLog"
)
SELECT json_object_agg(entity,actual) AS counts, sum(actual) AS total,
       bool_and(actual = expected) AND sum(actual) = 12016 AS counts_ok FROM counts \gset
\echo :counts
\echo Total :total

WITH schedule AS (
  SELECT "financingId", sum(amount) AS due, count(*) AS qty,
         max(amount) - min(amount) AS spread
  FROM "Installment" GROUP BY 1
), receipts AS (
  SELECT "financingId", sum(amount) AS collected
  FROM "Payment" GROUP BY 1
), ledger AS (
  SELECT f.*, s.due, s.qty, s.spread, coalesce(r.collected, 0) AS collected
  FROM "Financing" f
  LEFT JOIN schedule s ON s."financingId" = f.id
  LEFT JOIN receipts r ON r."financingId" = f.id
), balances AS (
  SELECT i.*, i.amount - coalesce(sum(a.amount),0) AS balance
  FROM "Installment" i LEFT JOIN "PaymentAllocation" a ON a."installmentId" = i.id
  GROUP BY i.id
), ordered AS (
  SELECT *, lag(balance) OVER (PARTITION BY "financingId" ORDER BY number) AS previous
  FROM balances
)
SELECT sum(principal) AS principal, sum(collected) AS paid, sum(principal-collected) AS outstanding,
       count(*) FILTER (WHERE status='SETTLED') AS settled,
       count(*) FILTER (WHERE status='ACTIVE') AS active,
       (SELECT count(*) FROM ordered WHERE balance>0 AND "dueOn"<DATE '2026-12-22') AS overdue,
       (SELECT count(*) FROM ordered WHERE balance>0 AND balance<amount) AS partial,
       (SELECT count(*) FROM ordered WHERE balance=0) AS full_count,
       count(*) FILTER (WHERE due IS DISTINCT FROM principal OR qty IS DISTINCT FROM term
         OR spread>0.01 OR collected>principal OR (status='SETTLED')<>(principal=collected))=0
       AND count(DISTINCT "customerId")=500
       AND count(DISTINCT date_trunc('month',"issuedOn"::timestamp))=12
       AND (SELECT count(DISTINCT date_trunc('month',"paidAt" AT TIME ZONE 'America/Caracas')) FROM "Payment")=12
       AND NOT EXISTS (SELECT FROM ordered WHERE balance<0 OR (balance<amount AND previous>0))
       AND NOT EXISTS (
         SELECT FROM "Payment" p JOIN "Financing" f ON p."financingId"=f.id
         LEFT JOIN "PaymentAllocation" a ON a."paymentId"=p.id
         GROUP BY p.id, f."issuedOn"
         HAVING sum(a.amount) IS DISTINCT FROM p.amount OR p."reversedAt" IS NOT NULL
            OR (p."paidAt" AT TIME ZONE 'America/Caracas')::date NOT BETWEEN f."issuedOn" AND DATE '2026-12-22'
       ) AS ledger_ok
FROM ledger \gset
\echo Principal :principal paid :paid outstanding :outstanding
\echo Settled :settled active :active overdue :overdue partial :partial paid_in_full :full_count

-- ON_ERROR_STOP turns a failed assertion into a nonzero exit status.
SELECT (:'counts_ok'::boolean AND :'ledger_ok'::boolean
  AND :principal=907415.50 AND :paid=527859.53 AND :outstanding=379555.97
  AND :settled=227 AND :active=473 AND :overdue=775 AND :partial=92 AND :full_count=2689
  AND EXISTS (SELECT FROM "AuditLog" WHERE action='DEMO_SEEDED'
    AND metadata->>'seed'='42307' AND metadata->>'date'='2026-12-22')
  AND EXISTS (SELECT FROM "_prisma_migrations" WHERE migration_name='202612220001_initial'
    AND finished_at IS NOT NULL AND rolled_back_at IS NULL)) AS verified \gset
\if :verified
  \echo Original demo verified
\else
  DO $$ BEGIN RAISE EXCEPTION 'Unexpected fixture or migration state'; END $$;
\endif
COMMIT;
