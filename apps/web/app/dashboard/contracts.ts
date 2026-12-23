import { z } from 'zod';
const decimal = z.string().regex(/^-?\d+\.\d{2}$/);
const count = z.number().int().nonnegative();
const base = { asOfDate: z.string().date() };
const range = { ...base, startDate: z.string().date(), endDate: z.string().date() };
const page = { ...base, page: count, total: count, limit: count };
export const buckets = [
  'NOT_DUE',
  'DAYS_1_30',
  'DAYS_31_60',
  'DAYS_61_90',
  'DAYS_91_PLUS',
] as const;
const payment = z.object({
  reference: z.string(),
  amount: decimal,
  paidAt: z.string().datetime(),
  status: z.enum(['POSTED', 'REVERSED']),
  customerName: z.string(),
});
const payments = z.object({ ...page, data: z.array(payment) });
const loan = z.object({
  code: z.string(),
  customerName: z.string(),
  issuedOn: z.string().date(),
  principal: decimal,
  outstanding: decimal,
  status: z.enum(['ACTIVE', 'SETTLED']),
});
const installment = z.object({
  financingCode: z.string(),
  number: count,
  customerName: z.string(),
  dueOn: z.string().date(),
  amount: decimal,
  outstanding: decimal,
  status: z.enum(['PARTIAL', 'PAID', 'PENDING']),
  overdue: z.boolean(),
});
const customer = z.object({
  code: z.string(),
  name: z.string(),
  email: z.string(),
  active: z.boolean(),
});
export const contracts = {
  branches: z.object({
    ...page,
    data: z.array(z.object({ id: z.string(), code: z.string(), name: z.string() })),
  }),
  summary: z.object({
    ...base,
    currency: z.literal('USD'),
    principal: decimal,
    collected: decimal,
    outstanding: decimal,
    overdue: decimal,
    recoveryPct: decimal.nullable(),
    delinquencyPct: decimal.nullable(),
    financingCount: count,
    activeFinancings: count,
    settledFinancings: count,
    totalCustomers: count,
    activeCustomers: count,
    upcomingInstallments: count,
    upcomingAmount: decimal,
  }),
  aging: z.object({
    ...base,
    outstanding: decimal,
    data: z
      .array(
        z.object({
          bucket: z.enum(buckets),
          outstanding: decimal,
          portfolioPct: decimal.nullable(),
          installments: count,
          customers: count,
        }),
      )
      .length(5)
      .refine((rows) => new Set(rows.map((r) => r.bucket)).size === 5),
  }),
  performance: z.object({
    ...range,
    data: z.array(
      z.object({
        branchId: z.string(),
        name: z.string(),
        compliancePct: decimal.nullable(),
        scheduled: decimal,
        applied: decimal,
        outstanding: decimal,
        overdue: decimal,
      }),
    ),
  }),
  trends: z.object({
    ...range,
    data: z.array(z.object({ bucketOn: z.string().date(), placed: decimal, net: decimal })),
  }),
  recent: payments,
  payments,
  customers: z.object({ ...page, data: z.array(customer) }),
  financings: z.object({ ...page, data: z.array(loan) }),
  installments: z.object({ ...page, data: z.array(installment) }),
  upcoming: z.object({ ...page, data: z.array(installment) }),
};
export type Resource = keyof typeof contracts;
export type Result<R extends Resource> = z.infer<(typeof contracts)[R]>;
export type Filters = { asOfDate: string; branchId?: string };
