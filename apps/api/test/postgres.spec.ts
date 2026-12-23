import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule, Database } from '../src/app.module';
import { configure } from '../src/http';
import { Decimal, businessDate, Amount, addDays } from '../src/domain';

jest.setTimeout(60000);
const integration = process.env.INTEGRATION === 'true' ? describe : describe.skip;
integration('PostgreSQL financial API', () => {
  let app: INestApplication, db: Database;
  let branchId: string, customerId: string, secondBranch: string;
  const key = randomBytes(32).toString('hex');
  const base = '/api/v1';
  const get = (path: string) => request(app.getHttpServer()).get(base + path);
  const post = (path: string, body: object, token: string = randomUUID()) =>
    request(app.getHttpServer())
      .post(base + path)
      .set('X-Private-Key', key)
      .set('Idempotency-Key', token)
      .send(body);
  const contract = (amount = '300.00', term = 3, issuedOn = '2024-01-31') => ({
    customerId,
    term,
    principal: amount,
    issuedOn,
    code: randomUUID().slice(0, 22),
  });
  const create = async (amount = '300.00') =>
    (await post('/financings', contract(amount)).expect(201)).body.id as string;
  const receipt = (financingId: string, amount: string, paidOn = '2024-02-01') => ({
    financingId,
    amount,
    paidOn,
    reference: randomUUID(),
  });
  beforeAll(async () => {
    await import('./check-db.cjs');
    process.env.PRIVATE_WRITE_KEY = key;
    process.env.APP_MODE = 'private-development';
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication({ logger: false });
    configure(app, true);
    await app.init();
    db = app.get(Database);
    const [actual] = await db.$queryRaw<
      { db: string; role: string }[]
    >`SELECT current_database() AS db,current_user AS role`;
    expect(actual).toEqual({ db: 'ordex_bi_test', role: 'ordex_test' });
    const createdAt = new Date('2023-01-01T12:00:00Z');
    branchId = (await db.branch.create({ data: { code: 'A', name: 'North', createdAt } })).id;
    secondBranch = (await db.branch.create({ data: { code: 'B', name: 'South', createdAt } })).id;
    customerId = (
      await db.customer.create({
        data: { branchId, code: 'TEST', name: 'Example', email: 'one@example.test', createdAt },
      })
    ).id;
  });
  afterAll(async () => {
    if (app) await app.close();
  });
  it('health and exportable OpenAPI', async () => {
    expect((await get('/health').expect(200)).body.database).toBe('up');
    const document = (await request(app.getHttpServer()).get('/docs-json').expect(200)).body;
    expect(document.paths[base + '/payments'].post.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Idempotency-Key', required: true }),
      ]),
    );
    for (const path of ['/financings', '/payments', '/payments/{id}/reverse']) {
      const headers = document.paths[base + path].post.parameters.filter(
        (p: { in: string }) => p.in === 'header',
      );
      expect(headers).toEqual([
        expect.objectContaining({ name: 'Idempotency-Key', required: true }),
      ]);
    }
    expect(JSON.stringify(document)).not.toContain(key);
  });
  it('rejects untrusted callers and supplied actors', async () => {
    await request(app.getHttpServer())
      .post(base + '/payments')
      .send({ actorId: randomUUID() })
      .expect(403);
    await post('/payments', { ...receipt(randomUUID(), '10.00'), actorId: randomUUID() }).expect(
      400,
    );
    await request(app.getHttpServer())
      .post(base + '/financings')
      .set('X-Private-Key', key)
      .send(contract())
      .expect(400);
  });
  it('creates, edits and disables clients without deleting history', async () => {
    const data = {
      branchId: secondBranch,
      name: 'Test customer',
      code: 'CL-01',
      email: 'test@example.test',
    };
    const id = (await post('/customers', data).expect(201)).body.id;
    await post('/customers', data).expect(409);
    await request(app.getHttpServer())
      .patch(base + '/customers/' + id)
      .set('X-Private-Key', key)
      .send({ active: false, name: 'Closed customer' })
      .expect(200);
    expect((await get('/customers/' + id)).body.active).toBe(false);
    await post('/financings', { ...contract(), customerId: id }).expect(409);
    expect(
      (await get('/customers?q=closed&status=INACTIVE&branchId=' + secondBranch)).body.total,
    ).toBe(1);
  });
  it('paginates, filters, rejects invalid parameters and returns 404', async () => {
    expect((await get('/branches?limit=1&page=2&order=desc').expect(200)).body.data[0].id).toBe(
      branchId,
    );
    expect((await get('/branches?page=10&limit=2').expect(200)).body.total).toBe(2);
    for (const path of [
      '/customers/abc',
      '/branches?unknown=x',
      '/financings?sortBy=invalid',
      '/customers?limit=101',
      '/payments?status=INVALID',
      '/dashboard/summary?asOfDate=2023-02-29',
      '/dashboard/revenue?granularity=minute',
      '/analytics/trends?startDate=2024-02-01&endDate=2024-01-01',
    ]) {
      expect((await get(path).expect(400)).body.statusCode).toBe(400);
    }
    await get('/payments/' + randomUUID()).expect(404);
  });
  it('zero denominators and fixed aging buckets for empty portfolios', async () => {
    const body = (await get('/branches/' + secondBranch + '/summary').expect(200)).body;
    expect(body).toMatchObject({
      outstanding: '0.00',
      averagePayment: null,
      averageFinancing: null,
      delinquencyPct: null,
      recoveryPct: null,
    });
    const aging = (await get('/analytics/aging?branchId=' + secondBranch).expect(200)).body;
    expect(aging.data).toHaveLength(5);
    expect(aging.data[0].portfolioPct).toBeNull();
  });
  it('installments use anchored month end, remaining cents and contract idempotency', async () => {
    const input = contract('1000.00'),
      token = randomUUID();
    const { body } = await post('/financings', input, token).expect(201);
    expect(body.installments.map((r: { amount: string }) => r.amount)).toEqual([
      '333.33',
      '333.33',
      '333.34',
    ]);
    expect(body.installments[1].dueOn).toBe('2024-02-29');
    expect((await post('/financings', input, token).expect(201)).body).toEqual(body);
    await post('/financings', { ...input, term: 4 }, token).expect(409);
    const before = await get('/financings/' + body.id + '/summary?asOfDate=2024-01-31').expect(200);
    expect(before.body).toMatchObject({
      overdue: '0.00',
      outstanding: '1000.00',
      upcomingInstallments: 2,
    });
    const next = await get('/financings/' + body.id + '/summary?asOfDate=2024-02-01').expect(200);
    expect(next.body).toMatchObject({
      overdue: '333.33',
      outstanding: '1000.00',
      delinquencyPct: '33.33',
    });
  });
  it.each(['0.00', '-10.00', '1.999', '1e3', 250, null])('invalid amount %p', async (amount) => {
    await post('/payments', { ...receipt(randomUUID(), '1.00'), amount }).expect(400);
  });
  it('covers several installments, prevents duplicates, rejects excess and settles', async () => {
    const id = await create();
    const body = receipt(id, '250.00');
    const token = randomUUID();
    const paid = await post('/payments', body, token).expect(201);
    expect(paid.body.allocations.map((r: { amount: string }) => r.amount)).toEqual([
      '100.00',
      '100.00',
      '50.00',
    ]);
    expect(paid.body.financing.outstanding).toBe('50.00');
    expect((await post('/payments', body, token).expect(201)).body).toEqual(paid.body);
    await post('/payments', { ...body, amount: '10.00' }, token).expect(409);
    await post('/payments', { ...body, amount: '10.00' }).expect(409);
    await post('/payments', receipt(id, '50.01')).expect(409);
    const rows = (await get('/financings/' + id + '/installments?order=asc').expect(200)).body.data;
    expect(rows[2]).toMatchObject({ status: 'PARTIAL', outstanding: '50.00' });
    expect((await post('/payments', receipt(id, '50.00')).expect(201)).body.financing.status).toBe(
      'SETTLED',
    );
    await post('/payments', receipt(id, '0.01')).expect(409);
    expect((await get('/financings/' + id).expect(200)).body.status).toBe('SETTLED');
  });
  it('serializes competing payments using real connections', async () => {
    const id = await create();
    const responses = await Promise.all([
      post('/payments', receipt(id, '200.00')),
      post('/payments', receipt(id, '200.00')),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.payment.count({ where: { financingId: id } })).toBe(1);
    expect((await get('/financings/' + id + '/summary')).body.outstanding).toBe('100.00');
  });
  it('returns one receipt for simultaneous identical requests', async () => {
    const id = await create(),
      token = randomUUID(),
      body = receipt(id, '50.00');
    const [a, b] = await Promise.all([
      post('/payments', body, token),
      post('/payments', body, token),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body).toEqual(b.body);
    expect(await db.payment.count({ where: { financingId: id } })).toBe(1);
  });
  it('effective dates preserve history and reverse once with an audited reason', async () => {
    const id = await create();
    const p = (await post('/payments', receipt(id, '300.00')).expect(201)).body;
    const reason = { reason: 'Test correction', reversedOn: '2024-03-02' };
    const path = '/payments/' + p.id + '/reverse';
    await post(path, { ...reason, reversedOn: '2024-01-31' }).expect(409);
    const token = randomUUID();
    const result = await post(path, reason, token).expect(201);
    expect(result.body.financing).toEqual({ outstanding: '300.00', status: 'ACTIVE' });
    expect((await post(path, reason, token)).body).toEqual(result.body);
    await post(path, reason).expect(409);
    const historical = (await get('/financings/' + id + '/summary?asOfDate=2024-02-29')).body;
    expect(historical).toMatchObject({
      collected: '300.00',
      outstanding: '0.00',
      settledFinancings: 1,
      recoveryPct: '100.00',
    });
    const after = (
      await get('/financings/' + id + '/summary?startDate=2024-03-01&endDate=2024-03-31')
    ).body;
    expect(after).toMatchObject({
      collected: '0.00',
      outstanding: '300.00',
      overdue: '200.00',
      period: { gross: '0.00', net: '-300.00', previousNet: '300.00', netChangePct: '-200.00' },
    });
    expect((await get('/payments/' + p.id + '?asOfDate=2024-02-29')).body).toMatchObject({
      reversedAt: null,
      reversalReason: null,
      status: 'POSTED',
    });
    expect((await get('/payments/' + p.id)).body).toMatchObject({
      reversalReason: reason.reason,
      status: 'REVERSED',
      reversedBy: 'private-development-operator',
    });
    expect(
      (await db.auditLog.findFirstOrThrow({ where: { action: 'PAYMENT_REVERSED' } })).metadata,
    ).toMatchObject({
      entityId: p.id,
      reason: reason.reason,
      operator: 'private-development-operator',
    });
    expect(await db.paymentAllocation.count({ where: { paymentId: p.id } })).toBe(3);
  });
  it('rolls back payment, allocation, contract and request if audit insert fails', async () => {
    const id = await create(),
      token = randomUUID();
    await db.$executeRawUnsafe(
      `ALTER TABLE "AuditLog" ADD CONSTRAINT test_failure CHECK (action <> 'PAYMENT_REGISTERED') NOT VALID`,
    );
    const previous = await db.installment.findMany({
      where: { financingId: id },
      orderBy: { number: 'asc' },
    });
    try {
      const failed = await post('/payments', receipt(id, '300.00'), token).expect(500);
      expect(failed.text).not.toContain('test_failure');
      expect(await db.payment.count({ where: { financingId: id } })).toBe(0);
      expect(await db.paymentAllocation.count({ where: { financingId: id } })).toBe(0);
      expect(await db.financialRequest.count({ where: { key: token } })).toBe(0);
      expect((await db.financing.findUniqueOrThrow({ where: { id } })).status).toBe('ACTIVE');
      expect(
        await db.installment.findMany({ where: { financingId: id }, orderBy: { number: 'asc' } }),
      ).toEqual(previous);
    } finally {
      await db.$executeRawUnsafe('ALTER TABLE "AuditLog" DROP CONSTRAINT test_failure');
    }
    await post('/payments', receipt(id, '300.00'), token).expect(201);
  });
  it('filters periods, reconciles SQL independently, separates principal from flows and groups aging', async () => {
    const loan = await create('600.00');
    await post('/payments', receipt(loan, '20.00')).expect(201);
    const query = '?branchId=' + branchId + '&asOfDate=2024-03-01';
    const portfolio = (await get('/analytics/portfolio' + query).expect(200)).body;
    const [sql] = await db.$queryRaw<{ principal: Amount; collected: Amount }[]>`
 SELECT (SELECT sum(principal) FROM "Financing" WHERE "branchId"=${branchId}::uuid AND "issuedOn"<=DATE '2024-03-01') AS principal,
 (SELECT sum(p.amount) FROM "Payment" p JOIN "Financing" f ON f.id=p."financingId" WHERE f."branchId"=${branchId}::uuid AND p."paidAt"<'2024-03-02 04:00Z' AND (p."reversedAt" IS NULL OR p."reversedAt">='2024-03-02 04:00Z')) AS collected`;
    expect(portfolio.principal).toBe(sql!.principal.toFixed(2));
    expect(portfolio.collected).toBe(sql!.collected.toFixed(2));
    expect(portfolio.outstanding).toBe(sql!.principal.minus(sql!.collected).toFixed(2));
    const aging = (await get('/analytics/aging' + query).expect(200)).body;
    expect(
      Decimal.sum(...aging.data.map((r: { outstanding: string }) => r.outstanding)).toFixed(2),
    ).toBe(portfolio.outstanding);
    const monthly = await get(
      '/analytics/trends?startDate=2024-01-01&endDate=2024-03-31&granularity=month',
    ).expect(200);
    expect(monthly.body.data).toHaveLength(3);
    expect(monthly.body.data[2].net).toMatch(/^-?\d+[.]\d{2}$/);
    expect(
      (await get('/dashboard/revenue?startDate=2024-02-28&endDate=2024-03-01&granularity=day')).body
        .data,
    ).toHaveLength(3);
    expect(
      (await get('/dashboard/revenue?startDate=2024-02-28&endDate=2024-03-06&granularity=week'))
        .body.data,
    ).toHaveLength(2);
    expect((await get('/payments?startDate=2024-03-01&endDate=2024-03-31')).body.total).toBe(0);
    expect((await get('/financings?branchId=' + secondBranch)).body.total).toBe(0);
  });
  it('resolves all nested routes and overdue lists', async () => {
    const id = await create();
    const installments = (await get('/financings/' + id + '/installments')).body.data;
    for (const path of [
      '/customers/' + customerId + '/payments',
      '/customers/' + customerId + '/financings',
      '/customers/' + customerId + '/summary',
      '/branches/' + branchId,
      '/financings/' + id + '/payments',
      '/installments',
      '/installments/' + installments[0].id,
      '/installments/upcoming?asOfDate=2024-01-31',
      '/dashboard/branches',
      '/dashboard/overdue',
      '/dashboard/recent-payments',
      '/dashboard/financing-status',
      '/analytics/collection-performance',
    ])
      await get(path).expect(200);
    const due = await get('/installments/overdue?asOfDate=2024-02-01').expect(200);
    expect(due.body.data.every((row: { overdue: boolean }) => row.overdue)).toBe(true);
    expect(due.body.total).toBeGreaterThan(0);
    expect(businessDate()).toMatch(/^20/);
  });

  it('denies writes in production even with a valid key', async () => {
    process.env.APP_MODE = 'production';
    try {
      await post('/financings', contract()).expect(403);
    } finally {
      process.env.APP_MODE = 'private-development';
    }
  });
  it('uses exact aging boundaries, distinct customers and decimal indicators', async () => {
    const createdAt = new Date('2023-01-01T04:00:00Z');
    const branch = await db.branch.create({ data: { code: 'C', name: 'Boundary', createdAt } });
    const customer = await db.customer.create({
      data: {
        branchId: branch.id,
        name: 'Age',
        code: 'AGE',
        email: 'aging@example.test',
        createdAt,
      },
    });
    const asOf = '2024-06-30';
    for (const age of [-1, 0, 1, 30, 31, 60, 61, 90, 91]) {
      const dto = {
        ...contract('10.00', 1, '2024-01-01'),
        customerId: customer.id,
        firstDueOn: addDays(asOf, -age),
      };
      await post('/financings', dto).expect(201);
    }
    const q = '?branchId=' + branch.id + '&asOfDate=' + asOf;
    const result = (await get('/analytics/aging' + q).expect(200)).body;
    expect(result.outstanding).toBe('90.00');
    expect(result.data.map((r: { installments: number }) => r.installments)).toEqual([
      2, 2, 2, 2, 1,
    ]);
    expect(result.data.every((r: { customers: number }) => r.customers === 1)).toBe(true);
    expect((await get('/dashboard/summary' + q).expect(200)).body).toMatchObject({
      totalCustomers: 1,
      activeCustomers: 1,
      principal: '90.00',
      outstanding: '90.00',
      overdue: '70.00',
      averageFinancing: '10.00',
      delinquencyPct: '77.78',
      recoveryPct: '0.00',
      upcomingAmount: '20.00',
    });
    expect(
      (await get('/analytics/collection-performance' + q).expect(200)).body.data[0].compliancePct,
    ).toBe('0.00');
    await get('/branches/' + secondBranch + '/summary' + q).expect(400);
  });
  it('reopens only reversed allocations and prioritizes those installments on the next receipt', async () => {
    const id = await create();
    const first = await post('/payments', receipt(id, '100.00')).expect(201);
    await post('/payments', receipt(id, '200.00', '2024-02-02')).expect(201);
    await post('/payments/' + first.body.id + '/reverse', {
      reason: 'First payment corrected',
      reversedOn: '2024-02-03',
    }).expect(201);
    const next = await post('/payments', receipt(id, '15.00', '2024-02-04')).expect(201);
    expect(next.body.allocations[0].installmentId).toBe(first.body.allocations[0].installmentId);
    expect(next.body.financing.outstanding).toBe('85.00');
    const snap = (await get('/financings/' + id + '/summary?asOfDate=2024-02-02')).body;
    expect(snap.averagePayment).toBe('150.00');
    expect(snap.outstanding).toBe('0.00');
  });
  it('serializes concurrent reversals with distinct keys and filters by historical state', async () => {
    const id = await create();
    const receiptId = (await post('/payments', receipt(id, '300.00')).expect(201)).body.id;
    const reverse = () =>
      post('/payments/' + receiptId + '/reverse', {
        reason: 'Concurrent correction',
        reversedOn: '2024-02-03',
      });
    const result = await Promise.all([reverse(), reverse()]);
    expect(result.map((r) => r.status).sort()).toEqual([201, 409]);
    const path = '/financings/' + id + '/summary?status=SETTLED&asOfDate=';
    expect((await get(path + '2024-02-02').expect(200)).body.collected).toBe('300.00');
    expect((await get(path + '2024-02-03').expect(200)).body.financingCount).toBe(0);
    expect(
      await db.auditLog.count({
        where: { action: 'PAYMENT_REVERSED', metadata: { path: ['entityId'], equals: receiptId } },
      }),
    ).toBe(1);
  });
});

integration('public service over isolated PostgreSQL', () => {
  it('allows every dashboard read, refuses writes even with a service credential', async () => {
    const token = randomBytes(32).toString('hex');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = module.createNestApplication({ logger: false });
    configure(app, false, token);
    await app.init();
    try {
      const client = request(app.getHttpServer());
      const auth = 'Bearer ' + token;
      const db = app.get(Database);
      const before = await db.payment.count();
      for (const path of [
        'branches',
        'dashboard/summary',
        'analytics/aging',
        'dashboard/branches',
        'analytics/trends',
        'dashboard/recent-payments',
        'customers',
        'financings',
        'installments',
        'installments/upcoming',
        'payments',
      ]) {
        const res = await client
          .get('/api/v1/' + path + '?asOfDate=2026-12-22')
          .set('Authorization', auth)
          .expect(200);
        expect(res.body.asOfDate).toBe('2026-12-22');
      }
      for (const path of ['customers', 'financings', 'payments', 'payments/1/reverse']) {
        await client
          .post('/api/v1/' + path)
          .set('Authorization', auth)
          .expect(404);
      }
      await client.patch('/api/v1/customers/1').set('Authorization', auth).expect(404);
      expect(await db.payment.count()).toBe(before);
    } finally {
      await app.close();
    }
  });
});
