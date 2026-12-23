import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService, Database, Requests, required } from './infrastructure';
import { CustomerDto, FinancingDto, UpdateCustomerDto } from './dto';
import { businessDate, day, schedule, serialize } from './domain';

@Injectable()
export class CustomersService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
  ) {}
  create(input: CustomerDto) {
    return this.db.$transaction(async (tx) => {
      const row = await tx.customer.create({
        data: { ...input, email: input.email.toLowerCase() },
      });
      await this.audit.record(tx, 'CUSTOMER_CREATED', row.id, { branchId: row.branchId });
      return row;
    });
  }
  update(id: string, input: UpdateCustomerDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Se requiere al menos un cambio');
    return this.db.$transaction(async (tx) => {
      const row = await tx.customer.update({
        where: { id },
        data: { ...input, email: input.email?.toLowerCase() },
      });
      await this.audit.record(tx, 'CUSTOMER_UPDATED', id, {
        fields: Object.keys(input).filter(
          (key) => input[key as keyof UpdateCustomerDto] !== undefined,
        ),
        active: row.active,
      });
      return row;
    });
  }
}

@Injectable()
export class FinancingsService {
  constructor(
    private readonly requests: Requests,
    private readonly audit: AuditService,
  ) {}
  create(input: FinancingDto, key: string) {
    return this.requests.execute(key, 'financing', input, async (tx) => {
      const first = input.firstDueOn ?? input.issuedOn;
      if (first < input.issuedOn || input.issuedOn > businessDate())
        throw new UnprocessableEntityException('Fechas del contrato inválidas');
      const [customer] = await tx.$queryRaw<
        { id: string; branchId: string; active: boolean; createdAt: Date }[]
      >`
 SELECT id,"branchId",active,"createdAt" FROM "Customer" WHERE id=${input.customerId}::uuid FOR UPDATE`;
      const owner = required(customer);
      if (!owner.active) throw new ConflictException('Cliente inactivo');
      if (input.issuedOn < businessDate(owner.createdAt))
        throw new UnprocessableEntityException('Emisión anterior al alta del cliente');
      const rows = schedule(input.principal, input.term, first);
      const financing = await tx.financing.create({
        data: {
          code: input.code,
          customerId: owner.id,
          branchId: owner.branchId,
          principal: input.principal,
          term: input.term,
          issuedOn: day(input.issuedOn),
          installments: { createMany: { data: rows } },
        },
        include: { installments: { orderBy: { number: 'asc' } } },
      });
      await this.audit.record(tx, 'FINANCING_CREATED', financing.id, {
        principal: input.principal,
        term: input.term,
        customerId: owner.id,
      });
      return serialize(financing);
    });
  }
}
