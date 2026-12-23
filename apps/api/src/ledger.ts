import { Prisma } from '@prisma/client';
import { period } from './domain';
import { RangeDto } from './dto';

export const sql = Prisma.sql;
export type Scope = { customerId?: string; financingId?: string; branchId?: string };
export const midnight = (date: string) =>
  sql`(${date}::date::timestamp AT TIME ZONE 'America/Caracas')`;
export const nextMidnight = (date: string) =>
  sql`((${date}::date+1)::timestamp AT TIME ZONE 'America/Caracas')`;

// Contracts and installments each have a separate aggregation grain. Never sum
// principal across allocation rows. Only expose reversals known at the cutoff.
export function ledger(input: RangeDto, scope: Scope = {}, status?: string) {
  const { asOfDate } = period(input);
  const until = nextMidnight(asOfDate);
  return sql`WITH loans AS (
 SELECT f.id,f.code,f."customerId",f."branchId",f.principal,f.currency,f."issuedOn",f.term,
 c.name AS "customerName" FROM "Financing" f JOIN "Customer" c ON c.id=f."customerId"
 WHERE f."issuedOn"<=${asOfDate}::date
 ${input.branchId ? sql`AND f."branchId"=${input.branchId}::uuid` : Prisma.empty}
 ${scope.branchId ? sql`AND f."branchId"=${scope.branchId}::uuid` : Prisma.empty}
 ${scope.customerId ? sql`AND f."customerId"=${scope.customerId}::uuid` : Prisma.empty}
 ${scope.financingId ? sql`AND f.id=${scope.financingId}::uuid` : Prisma.empty}
 ), receipts AS (
 SELECT p.id,p.reference,p.amount,p."financingId",p."paidAt",
 CASE WHEN p."reversedAt"<${until} THEN p."reversedAt" END AS "reversedAt",
 CASE WHEN p."reversedAt"<${until} THEN p."reversalReason" END AS "reversalReason",
 CASE WHEN p."reversedAt"<${until} THEN p."reversedBy" END AS "reversedBy"
 FROM "Payment" p JOIN loans l ON l.id=p."financingId" WHERE p."paidAt"<${until}
 ), balances AS (
 SELECT l.*,coalesce(r.paid,0) AS paid,l.principal-coalesce(r.paid,0) AS outstanding,
 CASE WHEN coalesce(r.paid,0)=l.principal THEN 'SETTLED' ELSE 'ACTIVE' END AS status
 FROM loans l LEFT JOIN (
 SELECT "financingId",sum(amount) AS paid FROM receipts WHERE "reversedAt" IS NULL GROUP BY 1
 ) r ON r."financingId"=l.id
 ), contracts AS (
 SELECT * FROM balances ${status ? sql`WHERE status=${status}` : Prisma.empty}
 ), payments AS (
 SELECT r.*,f."branchId",f."customerId",f."customerName",f.code AS "financingCode",
 CASE WHEN r."reversedAt" IS NULL THEN 'POSTED' ELSE 'REVERSED' END AS status
 FROM receipts r JOIN contracts f ON f.id=r."financingId"
 ), allocated AS (
 SELECT a."installmentId",sum(a.amount) AS paid FROM "PaymentAllocation" a
 JOIN receipts r ON r.id=a."paymentId" WHERE r."reversedAt" IS NULL GROUP BY 1
 ), dues AS (
 SELECT i.id,i."financingId",i.number,i."dueOn",i.amount,
 f."branchId",f."customerId",f."customerName",f.code AS "financingCode",
 coalesce(a.paid,0) AS paid,i.amount-coalesce(a.paid,0) AS outstanding,
 (${asOfDate}::date-i."dueOn") AS age,
 CASE WHEN i.amount=a.paid THEN 'PAID' WHEN a.paid>0 THEN 'PARTIAL' ELSE 'PENDING' END AS status,
 (i."dueOn"<${asOfDate}::date AND i.amount>coalesce(a.paid,0)) AS overdue
 FROM "Installment" i JOIN contracts f ON f.id=i."financingId"
 LEFT JOIN allocated a ON a."installmentId"=i.id
 ), events AS (
 SELECT "branchId","issuedOn" AS occurred,principal AS placed,0::numeric AS gross,0::numeric AS refunds FROM contracts
 UNION ALL SELECT "branchId",("paidAt" AT TIME ZONE 'America/Caracas')::date,0,amount,0 FROM payments
 UNION ALL SELECT "branchId",("reversedAt" AT TIME ZONE 'America/Caracas')::date,0,0,amount FROM payments WHERE "reversedAt" IS NOT NULL
 )`;
}
