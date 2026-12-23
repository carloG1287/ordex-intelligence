import { Body, Global, Module, Patch, Post, Query } from '@nestjs/common';
import { CustomersService, FinancingsService } from './commercial';
import {
  CustomerDto,
  CutoffDto,
  FinancingDto,
  MetricsDto,
  PageDto,
  PaymentDto,
  ReversalDto,
  SeriesDto,
  UpdateCustomerDto,
} from './dto';
import { Id, IdempotencyKey, Read, Resource, Write } from './http';
import { AnalyticsService, DashboardService } from './metrics';
import { PaymentAllocationsModule, PaymentsService } from './payments';
import { RecordsService } from './records';

@Global()
@Module({
  providers: [RecordsService, DashboardService],
  exports: [RecordsService, DashboardService],
})
export class ReportsModule {}

@Resource('customers')
class CustomersController {
  constructor(
    private records: RecordsService,
    private service: CustomersService,
    private reports: DashboardService,
  ) {}
  @Read('', 'Clientes por nombre, código, correo o fecha de alta')
  list(@Query() q: PageDto) {
    return this.records.list('customers', q);
  }
  @Read(':id', 'Ficha del cliente')
  one(@Id() id: string, @Query() q: CutoffDto) {
    return this.records.one('customers', id, q);
  }
  @Post()
  @Write('Registrar cliente', false)
  create(@Body() dto: CustomerDto) {
    return this.service.create(dto);
  }
  @Patch(':id')
  @Write('Actualizar datos o desactivar el cliente', false)
  update(@Id() id: string, @Body() dto: UpdateCustomerDto) {
    return this.service.update(id, dto);
  }
  @Read(':id/financings', 'Financiamientos del cliente')
  financings(@Id() customerId: string, @Query() q: PageDto) {
    return this.records.list('financings', q, { customerId });
  }
  @Read(':id/payments', 'Pagos del cliente')
  payments(@Id() customerId: string, @Query() q: PageDto) {
    return this.records.list('payments', q, { customerId });
  }
  @Read(':id/summary', 'Cartera del cliente')
  summary(@Id() customerId: string, @Query() q: MetricsDto) {
    return this.reports.summary(q, { customerId });
  }
}
@Module({ controllers: [CustomersController], providers: [CustomersService] })
export class CustomersModule {}

@Resource('branches')
class BranchesController {
  constructor(
    private records: RecordsService,
    private reports: DashboardService,
  ) {}
  @Read('', 'Sucursales')
  list(@Query() q: PageDto) {
    return this.records.list('branches', q);
  }
  @Read(':id', 'Datos de la sucursal')
  one(@Id() id: string, @Query() q: CutoffDto) {
    return this.records.one('branches', id, q);
  }
  @Read(':id/summary', 'Cartera de sucursal')
  summary(@Id() branchId: string, @Query() q: MetricsDto) {
    return this.reports.summary(q, { branchId });
  }
}
@Module({ controllers: [BranchesController] })
export class BranchesModule {}

@Resource('financings')
class FinancingsController {
  constructor(
    private records: RecordsService,
    private service: FinancingsService,
    private reports: DashboardService,
  ) {}
  @Read('', 'Contratos al corte')
  list(@Query() q: PageDto) {
    return this.records.list('financings', q);
  }
  @Read(':id', 'Contrato y saldo')
  one(@Id() id: string, @Query() q: CutoffDto) {
    return this.records.one('financings', id, q);
  }
  @Post()
  @Write('Crear contrato y plan de cuotas')
  create(@Body() dto: FinancingDto, @IdempotencyKey() key: string) {
    return this.service.create(dto, key);
  }
  @Read(':id/installments', 'Plan de cuotas al corte')
  installments(@Id() financingId: string, @Query() q: PageDto) {
    return this.records.list('installments', q, { financingId });
  }
  @Read(':id/payments', 'Pagos del contrato')
  payments(@Id() financingId: string, @Query() q: PageDto) {
    return this.records.list('payments', q, { financingId });
  }
  @Read(':id/summary', 'Resumen del contrato')
  summary(@Id() financingId: string, @Query() q: MetricsDto) {
    return this.reports.summary(q, { financingId });
  }
}
@Module({ controllers: [FinancingsController], providers: [FinancingsService] })
export class FinancingsModule {}

@Resource('installments')
class InstallmentsController {
  constructor(private records: RecordsService) {}
  @Read('', 'Cuotas y saldos')
  list(@Query() q: PageDto) {
    return this.records.list('installments', q);
  }
  @Read('overdue', 'Cuotas vencidas con saldo')
  overdue(@Query() q: PageDto) {
    return this.records.list('installments', q, { due: 'overdue' });
  }
  @Read('upcoming', 'Cuotas pendientes desde el día de corte')
  upcoming(@Query() q: PageDto) {
    return this.records.list('installments', q, { due: 'upcoming' });
  }
  @Read(':id', 'Detalle de cuota')
  one(@Id() id: string, @Query() q: CutoffDto) {
    return this.records.one('installments', id, q);
  }
}
@Module({ controllers: [InstallmentsController] })
export class InstallmentsModule {}

@Resource('payments')
class PaymentsController {
  constructor(
    private records: RecordsService,
    private service: PaymentsService,
  ) {}
  @Read('', 'Pagos por fecha efectiva')
  list(@Query() q: PageDto) {
    return this.records.list('payments', q);
  }
  @Read(':id', 'Pago y asignaciones originales')
  one(@Id() id: string, @Query() q: CutoffDto) {
    return this.records.one('payments', id, q);
  }
  @Post()
  @Write('Registrar y distribuir un pago')
  create(@Body() dto: PaymentDto, @IdempotencyKey() key: string) {
    return this.service.create(dto, key);
  }
  @Post(':id/reverse')
  @Write('Revertir un pago con motivo')
  reverse(@Id() id: string, @Body() dto: ReversalDto, @IdempotencyKey() key: string) {
    return this.service.reverse(id, dto, key);
  }
}
@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService],
  imports: [PaymentAllocationsModule],
})
export class PaymentsModule {}

@Resource('dashboard')
class DashboardController {
  constructor(
    private service: DashboardService,
    private series: AnalyticsService,
    private records: RecordsService,
  ) {}
  @Read('summary', 'Indicadores al corte y flujos del período')
  summary(@Query() q: MetricsDto) {
    return this.service.summary(q);
  }
  @Read('revenue', 'Recaudación bruta, reversiones y neto')
  revenue(@Query() q: SeriesDto) {
    return this.series.series(q);
  }
  @Read('branches', 'Cartera y flujos por sucursal')
  branches(@Query() q: MetricsDto) {
    return this.service.branches(q);
  }
  @Read('overdue', 'Detalle de mora al corte')
  overdue(@Query() q: PageDto) {
    return this.records.list('installments', q, { due: 'overdue', dashboard: true });
  }
  @Read('recent-payments', 'Movimientos recientes')
  recent(@Query() q: PageDto) {
    return this.records.list('payments', q, { dashboard: true });
  }
  @Read('financing-status', 'Distribución por estado de contrato')
  status(@Query() q: MetricsDto) {
    return this.service.byStatus(q);
  }
}
@Resource('analytics')
class AnalyticsController {
  constructor(
    private service: AnalyticsService,
    private dashboard: DashboardService,
  ) {}
  @Read('trends', 'Evolución de colocaciones y cobros')
  trends(@Query() q: SeriesDto) {
    return this.service.series(q);
  }
  @Read('aging', 'Antigüedad de la cartera al corte')
  aging(@Query() q: MetricsDto) {
    return this.service.aging(q);
  }
  @Read('collection-performance', 'Cumplimiento sobre cuotas del período por sucursal')
  performance(@Query() q: MetricsDto) {
    return this.dashboard.branches(q);
  }
  @Read('portfolio', 'Cartera consolidada y comparativo')
  portfolio(@Query() q: MetricsDto) {
    return this.dashboard.summary(q);
  }
}
@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
@Module({ controllers: [DashboardController], imports: [AnalyticsModule] })
export class DashboardModule {}
