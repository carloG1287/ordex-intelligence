import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Amount, period, ratio, serialize, variation } from './domain';
import { MetricsDto, SeriesDto } from './dto';
import { Database } from './infrastructure';
import { ledger, nextMidnight, Scope, sql } from './ledger';
import { RecordsService } from './records';

type Snapshot = {
  totalCustomers: number;
  activeCustomers: number;
  financingCount: number;
  activeFinancings: number;
  settledFinancings: number;
  principal: Amount;
  collected: Amount;
  outstanding: Amount;
  overdue: Amount;
  paymentCount: number;
  installmentCount: number;
  partialInstallments: number;
  overdueInstallments: number;
  upcomingInstallments: number;
  upcomingAmount: Amount;
};
type Flow = {
  placed: Amount;
  gross: Amount;
  refunds: Amount;
  net: Amount;
  previousNet: Amount;
  previousPlaced: Amount;
  paymentCount: number;
};
type Schedule = { scheduled: Amount; applied: Amount };

function stock(row: Snapshot) {
  return {
    totalCustomers: row.totalCustomers,
    activeCustomers: row.activeCustomers,
    financingCount: row.financingCount,
    activeFinancings: row.activeFinancings,
    settledFinancings: row.settledFinancings,
    principal: row.principal,
    collected: row.collected,
    outstanding: row.outstanding,
    overdue: row.overdue,
    paymentCount: row.paymentCount,
    installmentCount: row.installmentCount,
    partialInstallments: row.partialInstallments,
    overdueInstallments: row.overdueInstallments,
    upcomingInstallments: row.upcomingInstallments,
    upcomingAmount: row.upcomingAmount,
    recoveryPct: ratio(row.collected, row.principal, 100),
    delinquencyPct: ratio(row.overdue, row.outstanding, 100),
    averageFinancing: ratio(row.principal, new Prisma.Decimal(row.financingCount)),
    averagePayment: ratio(row.collected, new Prisma.Decimal(row.paymentCount)),
  };
}
function flow(row: Flow) {
  return {
    ...row,
    averagePayment: ratio(row.gross, new Prisma.Decimal(row.paymentCount)),
    netChangePct: variation(row.net, row.previousNet),
    placedChangePct: variation(row.placed, row.previousPlaced),
  };
}

export function snapshotQuery(input: MetricsDto, scope: Scope = {}) {
  const { asOfDate, startDate, endDate, previousStart, previousEnd } = period(input);
  const current = sql`occurred BETWEEN ${startDate}::date AND ${endDate}::date`;
  const previous = sql`occurred BETWEEN ${previousStart}::date AND ${previousEnd}::date`;
  return sql`${ledger(input, scope, input.status)}
 SELECT s.*,d.*,r.*,e.*,
 (SELECT count(*)::int FROM "Customer" c WHERE c."createdAt"<${nextMidnight(asOfDate)}
 ${scope.customerId ? sql`AND c.id=${scope.customerId}::uuid` : Prisma.empty}
 ${scope.branchId || input.branchId ? sql`AND c."branchId"=${scope.branchId ?? input.branchId}::uuid` : Prisma.empty}
 ${scope.financingId || input.status ? sql`AND EXISTS(SELECT FROM contracts WHERE "customerId"=c.id)` : Prisma.empty}) AS "totalCustomers"
 FROM (
 SELECT count(*)::int AS "financingCount",count(DISTINCT "customerId") FILTER(WHERE status='ACTIVE')::int AS "activeCustomers",
 count(*) FILTER(WHERE status='SETTLED')::int AS "settledFinancings", count(*) FILTER(WHERE status='ACTIVE')::int AS "activeFinancings",
 coalesce(sum(principal),0) AS principal,coalesce(sum(paid),0) AS collected,coalesce(sum(outstanding),0) AS outstanding FROM contracts
 ) s CROSS JOIN (
 SELECT count(*)::int AS "installmentCount", count(*) FILTER(WHERE status='PARTIAL')::int AS "partialInstallments",
 count(*) FILTER(WHERE overdue)::int AS "overdueInstallments",coalesce(sum(outstanding) FILTER(WHERE overdue),0) AS overdue,
 count(*) FILTER(WHERE age BETWEEN -29 AND 0 AND outstanding>0)::int AS "upcomingInstallments",
 coalesce(sum(outstanding) FILTER(WHERE age BETWEEN -29 AND 0),0) AS "upcomingAmount" FROM dues
 ) d CROSS JOIN (
 SELECT count(*) FILTER(WHERE "reversedAt" IS NULL)::int AS "paymentCount" FROM payments
 ) r CROSS JOIN (
 SELECT coalesce(sum(placed) FILTER(WHERE ${current}),0) AS placed,
 coalesce(sum(gross) FILTER(WHERE ${current}),0) AS gross,
 count(*) FILTER(WHERE ${current} AND gross>0)::int AS "receiptCount",
 coalesce(sum(refunds) FILTER(WHERE ${current}),0) AS refunds,
 coalesce(sum(gross-refunds) FILTER(WHERE ${current}),0) AS net,
 coalesce(sum(gross-refunds) FILTER(WHERE ${previous}),0) AS "previousNet",
 coalesce(sum(placed) FILTER(WHERE ${previous}),0) AS "previousPlaced" FROM events
 ) e`;
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly db: Database,
    private readonly records: RecordsService,
  ) {}
  async summary(input: MetricsDto, scope: Scope = {}) {
    if (scope.branchId && input.branchId && scope.branchId !== input.branchId.toLowerCase())
      throw new BadRequestException('Sucursal incompatible con la ruta');
    await this.records.ensure(scope);
    const [row] = await this.db.$queryRaw<(Snapshot & Flow & { receiptCount: number })[]>(
      snapshotQuery(input, scope),
    );
    const { placed, gross, refunds, net, previousNet, previousPlaced, receiptCount } = row!;
    return serialize({
      ...period(input),
      currency: 'USD',
      ...stock(row!),
      period: flow({
        placed,
        gross,
        refunds,
        net,
        previousNet,
        previousPlaced,
        paymentCount: receiptCount,
      }),
    });
  }
  async byStatus(input: MetricsDto) {
    const data = await this.db.$queryRaw`${ledger(input, {}, input.status)}
 SELECT status,count(*)::int AS count,sum(principal) AS principal,sum(outstanding) AS outstanding FROM contracts GROUP BY status ORDER BY status`;
    return serialize({ asOfDate: period(input).asOfDate, data });
  }
  async branches(input: MetricsDto) {
    const range = period(input);
    const data = await this.db.$queryRaw<
      (Schedule & { principal: Amount; collected: Amount; overdue: Amount; outstanding: Amount })[]
    >`
 ${ledger(input, {}, input.status)}, branch_stock AS (
 SELECT "branchId",count(*)::int AS contracts,count(DISTINCT "customerId")::int AS customers,sum(principal) AS principal,sum(paid) AS collected,sum(outstanding) AS outstanding FROM contracts GROUP BY 1
 ), branch_due AS (
 SELECT "branchId",sum(outstanding) FILTER(WHERE overdue) AS overdue,
 sum(amount) FILTER(WHERE "dueOn" BETWEEN ${range.startDate}::date AND ${range.endDate}::date) AS scheduled,
 sum(paid) FILTER(WHERE "dueOn" BETWEEN ${range.startDate}::date AND ${range.endDate}::date) AS applied FROM dues GROUP BY 1
 ), branch_flow AS (
 SELECT "branchId",sum(gross-refunds) AS net,sum(placed) AS placed FROM events
 WHERE occurred BETWEEN ${range.startDate}::date AND ${range.endDate}::date GROUP BY 1
 )
 SELECT b.id AS "branchId",b.name,coalesce(s.contracts,0) AS "financingCount",coalesce(s.customers,0) AS customers,
 coalesce(s.principal,0) AS principal,coalesce(s.collected,0) AS collected,coalesce(s.outstanding,0) AS outstanding,coalesce(d.overdue,0) AS overdue,
 coalesce(d.scheduled,0) AS scheduled,coalesce(d.applied,0) AS applied,
 coalesce(e.net,0) AS "periodNet",coalesce(e.placed,0) AS "periodPlaced"
 FROM "Branch" b LEFT JOIN branch_stock s ON s."branchId"=b.id LEFT JOIN branch_due d ON d."branchId"=b.id
 LEFT JOIN branch_flow e ON e."branchId"=b.id WHERE b."createdAt"<${nextMidnight(range.asOfDate)}
 ${input.branchId ? sql`AND b.id=${input.branchId}::uuid` : Prisma.empty} ORDER BY b.code`;
    return serialize({
      ...range,
      data: data.map((b) => ({
        ...b,
        recoveryPct: ratio(b.collected, b.principal, 100),
        delinquencyPct: ratio(b.overdue, b.outstanding, 100),
        compliancePct: ratio(b.applied, b.scheduled, 100),
      })),
    });
  }
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly db: Database) {}
  async series(input: SeriesDto) {
    const range = period(input);
    const grain = input.granularity;
    const data = await this.db.$queryRaw<
      { bucketOn: Date; placed: Amount; gross: Amount; refunds: Amount; net: Amount }[]
    >`
 ${ledger(input, {}, input.status)}, timeline AS (
 SELECT generate_series(date_trunc(${grain},${range.startDate}::date::timestamp),
 date_trunc(${grain},${range.endDate}::date::timestamp),('1 '||${grain})::interval) AS bucket
 ), movements AS (
 SELECT date_trunc(${grain},occurred::timestamp) AS bucket,sum(placed) AS placed,sum(gross) AS gross,sum(refunds) AS refunds,sum(gross-refunds) AS net
 FROM events WHERE occurred BETWEEN ${range.startDate}::date AND ${range.endDate}::date GROUP BY 1
 )
 SELECT t.bucket::date AS "bucketOn",coalesce(m.placed,0) AS placed,coalesce(m.gross,0) AS gross,coalesce(m.refunds,0) AS refunds,coalesce(m.net,0) AS net
 FROM timeline t LEFT JOIN movements m USING(bucket) ORDER BY t.bucket`;
    return serialize({
      ...range,
      granularity: grain,
      data: data.map((row, i) => ({
        ...row,
        netChangePct: i ? variation(row.net, data[i - 1]!.net) : null,
        placedChangePct: i ? variation(row.placed, data[i - 1]!.placed) : null,
      })),
    });
  }
  async aging(input: MetricsDto) {
    const data = await this.db.$queryRaw<{ outstanding: Amount; total: Amount }[]>`
 ${ledger(input, {}, input.status)}, buckets AS (
 SELECT * FROM (VALUES (1,'NOT_DUE'),(2,'DAYS_1_30'),(3,'DAYS_31_60'),(4,'DAYS_61_90'),(5,'DAYS_91_PLUS')) b(n,bucket)
 ), grouped AS (
 SELECT CASE WHEN age<=0 THEN 1 WHEN age<=30 THEN 2 WHEN age<=60 THEN 3 WHEN age<=90 THEN 4 ELSE 5 END AS n,
 count(*)::int AS installments,count(DISTINCT "customerId")::int AS customers,sum(outstanding) AS outstanding
 FROM dues WHERE outstanding>0 GROUP BY 1
 ) SELECT b.bucket, coalesce(g.installments,0) AS installments,coalesce(g.customers,0) AS customers,
 coalesce(g.outstanding,0) AS outstanding,coalesce(sum(g.outstanding) OVER(),0) AS total
 FROM buckets b LEFT JOIN grouped g USING(n) ORDER BY b.n`;
    return serialize({
      asOfDate: period(input).asOfDate,
      outstanding: data[0]!.total,
      data: data.map(({ total, ...row }) => ({
        ...row,
        portfolioPct: ratio(row.outstanding, total, 100),
      })),
    });
  }
}
