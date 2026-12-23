import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PageDto, CutoffDto } from './dto';
import { Database, required } from './infrastructure';
import { ledger, midnight, nextMidnight, Scope, sql } from './ledger';
import { period, serialize } from './domain';

const resources = {
  customers: {
    sort: ['name', 'code', 'email', 'createdAt'],
    status: ['ACTIVE', 'INACTIVE'],
    date: '"createdAt"',
    search: "concat_ws(' ',name,code,email)",
  },
  branches: {
    sort: ['name', 'code', 'createdAt'],
    status: [],
    date: '"createdAt"',
    search: "concat_ws(' ',name,code)",
  },
  financings: {
    sort: ['issuedOn', 'principal', 'code', 'outstanding', 'term'],
    status: ['ACTIVE', 'SETTLED'],
    date: '"issuedOn"',
    search: 'concat_ws(\' \',"customerName",code)',
  },
  installments: {
    sort: ['dueOn', 'number', 'amount', 'outstanding'],
    status: ['PENDING', 'PAID', 'PARTIAL', 'OVERDUE', 'UPCOMING'],
    date: '"dueOn"',
    search: 'concat_ws(\' \',"customerName","financingCode")',
  },
  payments: {
    sort: ['paidAt', 'reference', 'amount'],
    status: ['POSTED', 'REVERSED'],
    date: '"paidAt"',
    search: 'concat_ws(\' \',"customerName","financingCode",reference)',
  },
};
type Resource = keyof typeof resources;
type PageScope = Scope & { id?: string; due?: 'overdue' | 'upcoming'; dashboard?: boolean };
type Row = { id: string; total: number; [key: string]: unknown };
@Injectable()
export class RecordsService {
  constructor(private readonly db: Database) {}
  async ensure(scope: Scope) {
    const select = { id: true };
    if (scope.customerId)
      required(await this.db.customer.findUnique({ where: { id: scope.customerId }, select }));
    if (scope.branchId)
      required(await this.db.branch.findUnique({ where: { id: scope.branchId }, select }));
    if (scope.financingId)
      required(await this.db.financing.findUnique({ where: { id: scope.financingId }, select }));
  }
  async one(resource: Resource, id: string, cut: CutoffDto) {
    const rows = await this.list(resource, Object.assign(new PageDto(), cut), {
      id,
      ...(resource === 'financings' ? { financingId: id } : {}),
    });
    const row = required(rows.data[0]);
    if (resource === 'payments') {
      const allocations = await this.db.paymentAllocation.findMany({
        where: { paymentId: id },
        orderBy: { installment: { number: 'asc' } },
        select: { amount: true, installmentId: true },
      });
      return { ...row, allocations: serialize(allocations) };
    }
    return row;
  }
  async list(resource: Resource, query: PageDto, scope: PageScope = {}) {
    const { asOfDate } = period({
      asOfDate: query.asOfDate ?? (resource === 'installments' ? undefined : query.endDate),
    });
    const { startDate, endDate, branchId, status, page, limit } = query;
    if (startDate && endDate && startDate > endDate)
      throw new BadRequestException('Intervalo invertido');
    if (!scope.id) await this.ensure(scope);
    const spec = resources[resource];
    const sort = query.sortBy ?? spec.sort[0]!;
    if (!spec.sort.includes(sort))
      throw new BadRequestException('Orden permitido: ' + spec.sort.join(', '));
    const direction = query.order ?? (resource === 'payments' ? 'desc' : 'asc');
    const filters: Prisma.Sql[] = [];
    if (scope.id) filters.push(sql`id=${scope.id}::uuid`);
    if (query.q) filters.push(sql`strpos(lower(${Prisma.raw(spec.search)}),lower(${query.q}))>0`);
    if (status) {
      const allowed = scope.dashboard ? ['ACTIVE', 'SETTLED'] : spec.status;
      if (!allowed.includes(status))
        throw new BadRequestException('Estado no admitido para este recurso');
      if (!scope.dashboard) {
        if (status === 'OVERDUE') filters.push(sql`overdue`);
        else if (status === 'UPCOMING') filters.push(sql`age<=0 AND outstanding>0`);
        else filters.push(sql`status=${status}`);
      }
    }
    if (scope.due)
      filters.push(scope.due === 'overdue' ? sql`overdue` : sql`age<=0 AND outstanding>0`);
    const timestamp = ['customers', 'branches', 'payments'].includes(resource);
    const column = Prisma.raw(spec.date);
    if (startDate)
      filters.push(sql`${column}>=${timestamp ? midnight(startDate) : sql`${startDate}::date`}`);
    if (endDate)
      filters.push(
        timestamp ? sql`${column}<${nextMidnight(endDate)}` : sql`${column}<=${endDate}::date`,
      );
    let source: Prisma.Sql;
    if (resource === 'customers' || resource === 'branches') {
      const customers = resource === 'customers';
      if (branchId) filters.push(sql`${customers ? sql`"branchId"` : sql`id`}=${branchId}::uuid`);
      source = sql`WITH records AS (SELECT * ${customers ? sql`,CASE WHEN active THEN 'ACTIVE' ELSE 'INACTIVE' END AS status` : Prisma.empty}
 FROM ${customers ? sql`"Customer"` : sql`"Branch"`} WHERE "createdAt"<${nextMidnight(asOfDate)})`;
    } else {
      const table =
        resource === 'financings'
          ? sql`contracts`
          : resource === 'installments'
            ? sql`dues`
            : sql`payments`;
      source = sql`${ledger({ asOfDate, branchId }, scope, scope.dashboard ? status : undefined)}, records AS (SELECT * FROM ${table})`;
    }
    const base = sql`${source} SELECT *,count(*) OVER()::int AS total FROM records
 ${filters.length ? sql`WHERE ${Prisma.join(filters, ' AND ')}` : Prisma.empty}`;
    // Only constants from the resource allowlist can reach the identifier position.
    const orderBy = Prisma.raw('"' + sort + '"');
    const rows = await this.db.$queryRaw<
      Row[]
    >`${base} ORDER BY ${orderBy} ${direction === 'desc' ? sql`DESC` : sql`ASC`},id LIMIT ${limit} OFFSET ${(page - 1) * limit}`;
    let total = rows[0]?.total ?? 0;
    if (!rows.length && page > 1) {
      const [count] = await this.db.$queryRaw<
        { total: number }[]
      >`SELECT count(*)::int AS total FROM (${base}) all_rows`;
      total = count!.total;
    }
    return {
      data: rows.map((row) => {
        const copy: Record<string, unknown> = { ...row };
        delete copy.total;
        return serialize(copy) as Record<string, unknown>;
      }),
      page,
      limit,
      total,
      asOfDate,
    };
  }
}
