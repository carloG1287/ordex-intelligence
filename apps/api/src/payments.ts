import {
  ConflictException,
  Injectable,
  Module,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Amount, Decimal, businessDate, zero } from './domain';
import { PaymentDto, ReversalDto } from './dto';
import { AuditService, Requests, Tx, required } from './infrastructure';

type Balance = { id: string; balance: Amount };
@Injectable()
export class PaymentAllocationsService {
  distribute(ordered: Balance[], amount: Amount) {
    if (!amount.isPositive() || amount.isZero())
      throw new UnprocessableEntityException('Pago no positivo');
    let remainder = amount;
    const allocations: { installmentId: string; amount: Amount }[] = [];
    for (const row of ordered) {
      if (remainder.isZero()) break;
      if (row.balance.isZero()) continue;
      const applied = Decimal.min(row.balance, remainder);
      allocations.push({ installmentId: row.id, amount: applied });
      remainder = remainder.minus(applied);
    }
    if (!remainder.isZero()) throw new ConflictException('Pago superior al saldo pendiente');
    return allocations;
  }
  async balances(tx: Tx, id: string) {
    return tx.$queryRaw<Balance[]>`
 SELECT i.id, i.amount-coalesce(sum(a.amount) FILTER(WHERE p."reversedAt" IS NULL),0) AS balance
 FROM "Installment" i
 LEFT JOIN "PaymentAllocation" a ON a."installmentId"=i.id
 LEFT JOIN "Payment" p ON p.id=a."paymentId"
 WHERE i."financingId"=${id}::uuid
 GROUP BY i.id ORDER BY i."dueOn",i.number`;
  }
}
@Module({ providers: [PaymentAllocationsService], exports: [PaymentAllocationsService] })
export class PaymentAllocationsModule {}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly requests: Requests,
    private readonly audit: AuditService,
    private readonly allocator: PaymentAllocationsService,
  ) {}
  private async lock(tx: Tx, id: string, on?: string) {
    const [contract] = await tx.$queryRaw<
      { issuedOn: Date }[]
    >`SELECT "issuedOn" FROM "Financing" WHERE id=${id}::uuid FOR UPDATE`;
    const issued = required(contract).issuedOn.toISOString().slice(0, 10);
    const now = new Date();
    const today = businessDate(now);
    const effective = on ?? today;
    if (effective < issued || effective > today)
      throw new UnprocessableEntityException('Fecha efectiva fuera del intervalo permitido');
    const last = await tx.payment.aggregate({
      where: { financingId: id },
      _max: { paidAt: true, reversedAt: true },
    });
    const at =
      effective === today
        ? now
        : (
            await tx.$queryRaw<
              { at: Date }[]
            >`SELECT ${effective}::date::timestamp AT TIME ZONE 'America/Caracas' AS at`
          )[0]!.at;
    for (const latest of [last._max.paidAt, last._max.reversedAt]) {
      if (!latest) continue;
      if (businessDate(latest) > effective)
        throw new ConflictException('Movimiento anterior al último evento del contrato');
      if (at < latest) at.setTime(latest.getTime());
    }
    return at;
  }
  private async refresh(tx: Tx, id: string, touched: string[]) {
    await tx.installment.updateMany({
      where: { financingId: id, id: { in: touched } },
      data: { updatedAt: new Date() },
    });
    const rows = await this.allocator.balances(tx, id);
    const outstanding = rows.reduce((sum, row) => sum.plus(row.balance), zero);
    const status = outstanding.isZero() ? 'SETTLED' : 'ACTIVE';
    await tx.financing.update({ where: { id }, data: { status } });
    return { outstanding, status };
  }
  create(input: PaymentDto, key: string) {
    return this.requests.execute(key, 'payment', input, async (tx) => {
      const { financingId, amount, reference } = input;
      const paidAt = await this.lock(tx, financingId, input.paidOn);
      const parts = this.allocator.distribute(
        await this.allocator.balances(tx, financingId),
        new Decimal(amount),
      );
      const payment = await tx.payment.create({ data: { financingId, reference, paidAt, amount } });
      await tx.paymentAllocation.createMany({
        data: parts.map((part) => ({ ...part, financingId, paymentId: payment.id })),
      });
      const financing = await this.refresh(
        tx,
        financingId,
        parts.map((p) => p.installmentId),
      );
      await this.audit.record(tx, 'PAYMENT_REGISTERED', payment.id, {
        financingId,
        amount,
        reference,
        paidAt: paidAt.toISOString(),
      });
      return { ...payment, allocations: parts, financing };
    });
  }
  reverse(id: string, input: ReversalDto, key: string) {
    return this.requests.execute(key, 'reverse:' + id, input, async (tx) => {
      const { financingId } = required(
        await tx.payment.findUnique({ where: { id }, select: { financingId: true } }),
      );
      const reversedAt = await this.lock(tx, financingId, input.reversedOn);
      const changed = await tx.payment.updateMany({
        where: { id, reversedAt: null },
        data: { reversedAt, reversedBy: this.audit.actor, reversalReason: input.reason },
      });
      if (!changed.count) throw new ConflictException('El pago ya fue revertido');
      const payment = await tx.payment.findUniqueOrThrow({
        where: { id },
        include: { allocations: true },
      });
      const financing = await this.refresh(
        tx,
        financingId,
        payment.allocations.map((a) => a.installmentId),
      );
      await this.audit.record(tx, 'PAYMENT_REVERSED', id, {
        financingId,
        reason: input.reason,
        reversedAt: reversedAt.toISOString(),
        amount: payment.amount.toFixed(2),
      });
      return { ...payment, financing };
    });
  }
}
