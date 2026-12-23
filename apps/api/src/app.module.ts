import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse } from '@nestjs/swagger';
import type { HealthResponse } from '@ordex-bi/shared';
import { CoreModule, Database } from './infrastructure';
import {
  ReportsModule,
  CustomersModule,
  BranchesModule,
  FinancingsModule,
  InstallmentsModule,
  PaymentsModule,
  DashboardModule,
} from './modules';
export { Database } from './infrastructure';

@Controller('health')
class HealthController {
  constructor(private readonly db: Database) {}

  @Get()
  @ApiOkResponse({ description: 'API y PostgreSQL disponibles' })
  @ApiServiceUnavailableResponse({ description: 'PostgreSQL no disponible' })
  async check(): Promise<HealthResponse> {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up', checkedAt: new Date().toISOString() };
    } catch {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'down',
        checkedAt: new Date().toISOString(),
      } satisfies HealthResponse);
    }
  }
}

@Module({
  controllers: [HealthController],
  imports: [
    CoreModule,
    ReportsModule,
    CustomersModule,
    BranchesModule,
    FinancingsModule,
    InstallmentsModule,
    PaymentsModule,
    DashboardModule,
  ],
})
export class AppModule {}
