import { demoAccess } from './demo';
import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  Controller,
  Get,
  Param,
  UseGuards,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import { ApiErrors, IdPipe, PrivateGuard } from './infrastructure';

// Swagger documents this header once through @Write, with its canonical spelling.
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>().headers[
      'idempotency-key'
    ],
);
export const Id = () => Param('id', IdPipe);
export const Resource = (path: string) => applyDecorators(Controller(path), ApiTags(path));
export const Write = (summary: string, financial = true) =>
  applyDecorators(
    UseGuards(PrivateGuard),
    ApiSecurity('privateKey'),
    ApiOperation({ summary }),
    ...(financial
      ? [
          ApiHeader({
            name: 'Idempotency-Key',
            schema: { type: 'string', pattern: '^[A-Za-z0-9_.:-]{1,128}$' },
            required: true,
            description:
              'Clave global de 1 a 128 caracteres. Repetir el contenido para recuperar el resultado.',
          }),
        ]
      : []),
  );
export const Read = (path: string, summary: string) =>
  applyDecorators(Get(path), ApiOperation({ summary }), ApiOkResponse({ description: summary }));

export function configure(app: INestApplication, docs: boolean, demoToken?: string) {
  if (demoToken !== undefined) {
    app.use(demoAccess(demoToken));
    docs = false;
  }
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiErrors(demoToken !== undefined));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  if (!docs) return;
  const metadata = new DocumentBuilder()
    .setTitle('Ordex Intelligence')
    .setVersion('1')
    .setDescription(
      'Entorno privado. Importes USD como cadenas de dos decimales. Fechas comerciales en America/Caracas. Los saldos usan asOfDate y los flujos startDate y endDate inclusivos. Orden ascendente salvo pagos. Clave privada para escrituras y clave de idempotencia adicional para movimientos financieros.',
    )
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-Private-Key' }, 'privateKey')
    .build();
  const document = SwaggerModule.createDocument(app, metadata);
  const decimal = { type: 'string', example: '1000.00', pattern: '^-?[0-9]+[.][0-9]{2}$' };
  const id = { type: 'string', format: 'uuid' };
  const count = { type: 'integer', minimum: 0 };
  const percentage = { ...decimal, nullable: true };
  const date = { type: 'string', format: 'date' };
  const related = {
    branchId: id,
    customerId: id,
    customerName: { type: 'string' },
    financingCode: { type: 'string' },
  };
  const range = { startDate: date, endDate: date, previousStart: date, previousEnd: date };
  const timestamps = {
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  };
  const properties = {
    customers: {
      ...timestamps,
      status: { type: 'string' },
      id,
      code: { type: 'string' },
      branchId: id,
      name: { type: 'string' },
      email: { type: 'string' },
      active: { type: 'boolean' },
    },
    branches: { ...timestamps, id, code: { type: 'string' }, name: { type: 'string' } },
    financings: {
      id,
      code: { type: 'string' },
      currency: { type: 'string', enum: ['USD'] },
      customerName: { type: 'string' },
      customerId: id,
      branchId: id,
      principal: decimal,
      paid: decimal,
      outstanding: decimal,
      installments: { type: 'array', items: { $ref: '#/components/schemas/installments' } },
      term: { type: 'integer' },
      issuedOn: { type: 'string', format: 'date' },
      status: { type: 'string' },
    },
    installments: {
      ...related,
      id,
      number: count,
      age: { type: 'integer' },
      financingId: id,
      dueOn: { type: 'string', format: 'date' },
      amount: decimal,
      paid: decimal,
      outstanding: decimal,
      overdue: { type: 'boolean' },
      status: { type: 'string' },
    },
    payments: {
      ...related,
      id,
      status: { type: 'string' },
      financingId: id,
      amount: decimal,
      reference: { type: 'string' },
      paidAt: { type: 'string', format: 'date-time' },
      allocations: {
        type: 'array',
        items: { type: 'object', properties: { installmentId: id, amount: decimal } },
      },
      financing: {
        type: 'object',
        properties: { outstanding: decimal, status: { type: 'string' } },
      },
      reversalReason: { type: 'string', nullable: true },
      reversedBy: { type: 'string', nullable: true },
      reversedAt: { type: 'string', format: 'date-time', nullable: true },
    },
  };
  const schemas = document.components!.schemas!;
  for (const [name, fields] of Object.entries(properties))
    schemas[name] = { type: 'object', properties: fields };
  const groups: Record<string, object> = {
    aging: {
      bucket: {
        type: 'string',
        enum: ['NOT_DUE', 'DAYS_1_30', 'DAYS_31_60', 'DAYS_61_90', 'DAYS_91_PLUS'],
      },
      customers: count,
      installments: count,
      outstanding: decimal,
      portfolioPct: percentage,
    },
    series: {
      bucketOn: date,
      placed: decimal,
      gross: decimal,
      refunds: decimal,
      net: decimal,
      netChangePct: percentage,
      placedChangePct: percentage,
    },
    branchResult: {
      branchId: id,
      name: { type: 'string' },
      financingCount: count,
      customers: count,
      principal: decimal,
      collected: decimal,
      outstanding: decimal,
      overdue: decimal,
      scheduled: decimal,
      applied: decimal,
      periodNet: decimal,
      periodPlaced: decimal,
      recoveryPct: percentage,
      delinquencyPct: percentage,
      compliancePct: percentage,
    },
    distribution: { status: { type: 'string' }, count, principal: decimal, outstanding: decimal },
  };
  for (const [key, fields] of Object.entries(groups))
    schemas[key] = { type: 'object', properties: { ...fields } };
  schemas.Summary = {
    type: 'object',
    properties: {
      asOfDate: date,
      startDate: date,
      endDate: date,
      previousStart: date,
      previousEnd: date,
      currency: { type: 'string', enum: ['USD'] },
      totalCustomers: count,
      activeCustomers: count,
      financingCount: count,
      paymentCount: count,
      installmentCount: count,
      partialInstallments: count,
      overdueInstallments: count,
      upcomingInstallments: count,
      upcomingAmount: decimal,
      averagePayment: percentage,
      averageFinancing: percentage,
      principal: decimal,
      collected: decimal,
      outstanding: decimal,
      overdue: decimal,
      activeFinancings: { type: 'integer' },
      settledFinancings: { type: 'integer' },
      recoveryPct: { ...decimal, nullable: true },
      delinquencyPct: { ...decimal, nullable: true },
      period: {
        type: 'object',
        properties: {
          placed: decimal,
          gross: decimal,
          refunds: decimal,
          net: decimal,
          previousNet: decimal,
          previousPlaced: decimal,
          netChangePct: percentage,
          placedChangePct: percentage,
          paymentCount: count,
          averagePayment: percentage,
        },
      },
    },
  };
  schemas.Error = {
    type: 'object',
    properties: {
      statusCode: { type: 'integer' },
      code: { type: 'string' },
      message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
    },
  };
  const json = (schema: object) => ({ 'application/json': { schema } });
  for (const [path, routes] of Object.entries(document.paths)) {
    if (path.endsWith('/health') && routes.get) {
      for (const [statusCode, status, database] of [
        ['200', 'ok', 'up'],
        ['503', 'unavailable', 'down'],
      ] as const) {
        routes.get.responses[statusCode] = {
          description: status,
          content: json({
            type: 'object',
            properties: {
              status: { type: 'string', enum: [status] },
              database: { type: 'string', enum: [database] },
              checkedAt: { type: 'string', format: 'date-time' },
            },
          }),
        };
      }
      continue;
    }
    for (const method of ['get', 'post', 'patch'] as const) {
      const operation = routes[method];
      if (!operation) continue;
      for (const parameter of operation.parameters ?? []) {
        if (!('name' in parameter)) continue;
        if (parameter.in === 'path') parameter.schema = id;
        if (
          ['page', 'limit'].includes(parameter.name) &&
          parameter.schema &&
          'type' in parameter.schema
        )
          parameter.schema.type = 'integer';
      }
      const parts = path.split('/');
      const last = parts.at(-1)!;
      const group = parts[3]!;
      const name =
        last === 'recent-payments'
          ? 'payments'
          : ['overdue', 'upcoming'].includes(last)
            ? 'installments'
            : last in properties
              ? last
              : group;
      const summary = ['portfolio', 'summary'].includes(last);
      const page =
        method === 'get' &&
        !summary &&
        last !== '{id}' &&
        ((group !== 'analytics' && group !== 'dashboard') ||
          ['overdue', 'recent-payments'].includes(last));
      const row =
        name in properties ? { $ref: '#/components/schemas/' + name } : { type: 'object' };
      const aggregate =
        last === 'aging'
          ? 'aging'
          : last === 'financing-status'
            ? 'distribution'
            : ['branches', 'collection-performance'].includes(last)
              ? 'branchResult'
              : 'series';
      const schema = summary
        ? { $ref: '#/components/schemas/Summary' }
        : page
          ? {
              type: 'object',
              properties: {
                asOfDate: date,
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                data: { type: 'array', items: row },
              },
            }
          : ['analytics', 'dashboard'].includes(group)
            ? {
                type: 'object',
                properties: {
                  asOfDate: date,
                  ...(['series', 'branchResult'].includes(aggregate) ? range : {}),
                  ...(aggregate === 'series'
                    ? { granularity: { type: 'string', enum: ['day', 'week', 'month'] } }
                    : {}),
                  ...(last === 'aging' ? { outstanding: decimal } : {}),
                  data: { type: 'array', items: { $ref: '#/components/schemas/' + aggregate } },
                },
              }
            : row;
      operation.responses[method === 'post' ? '201' : '200'] = {
        description: operation.summary ?? 'Resultado',
        content: json(schema),
      };
      for (const [status, description] of Object.entries({
        400: 'Parámetros inválidos',
        404: 'Recurso inexistente',
        500: 'Error interno sin detalles del motor',
        ...(method === 'get'
          ? {}
          : {
              403: 'Acceso privado requerido',
              409: 'Conflicto de estado, clave o referencia',
              422: 'Regla financiera incumplida',
            }),
      })) {
        operation.responses[status] = {
          description,
          content: json({ $ref: '#/components/schemas/Error' }),
        };
      }
    }
  }
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: false, validatorUrl: null },
  });
}
