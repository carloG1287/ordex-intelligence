import {
  BadRequestException,
  Catch,
  ConflictException,
  ForbiddenException,
  Global,
  HttpException,
  Injectable,
  Module,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  ArgumentsHost,
  CanActivate,
  ExecutionContext,
  ExceptionFilter,
  OnModuleDestroy,
  PipeTransform,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { createHash, timingSafeEqual } from 'node:crypto';
import { serialize, uuidPattern } from './domain';

@Injectable()
export class Database extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
export type Tx = Prisma.TransactionClient;
const operator = 'private-development-operator';

@Injectable()
export class PrivateGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const supplied = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>().headers['x-private-key'];
    const expected = process.env.PRIVATE_WRITE_KEY;
    if (
      process.env.APP_MODE !== 'private-development' ||
      !expected ||
      expected.length < 32 ||
      !supplied ||
      Buffer.byteLength(expected) !== Buffer.byteLength(supplied) ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
    ) {
      throw new ForbiddenException('Escrituras privadas deshabilitadas o clave inválida');
    }
    return true;
  }
}
export class IdPipe implements PipeTransform {
  transform(value: string) {
    if (!uuidPattern.test(value)) throw new BadRequestException('Identificador inválido');
    return value.toLowerCase();
  }
}

@Catch()
export class ApiErrors implements ExceptionFilter {
  constructor(private readonly demo = false) {}
  catch(error: unknown, host: ArgumentsHost) {
    const res = host
      .switchToHttp()
      .getResponse<{ status: (s: number) => { json: (v: unknown) => void } }>();
    if (this.demo) {
      const status = error instanceof HttpException ? error.getStatus() : 500;
      return res.status(status).json({ statusCode: status, message: 'Consulta no disponible' });
    }
    if (error instanceof ServiceUnavailableException)
      return res.status(503).json(error.getResponse());
    let status = 500,
      code = 'INTERNAL_ERROR',
      message: unknown = 'Error interno';
    if (error instanceof HttpException) {
      status = error.getStatus();
      code = error.name.replace('Exception', '');
      const body = error.getResponse();
      message =
        typeof body === 'string'
          ? body
          : ((body as { message?: unknown }).message ?? error.message);
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        status = 409;
        code = 'DUPLICATE';
        message = 'Registro o referencia duplicada';
      } else if (['P2003', 'P2025'].includes(error.code)) {
        status = 404;
        code = 'NOT_FOUND';
        message = 'Registro relacionado inexistente';
      } else if (['P2034', 'P2028', 'P2024'].includes(error.code)) {
        status = 409;
        code = 'RETRY';
        message = 'Reintente con la misma clave';
      }
    }
    res.status(status).json({ statusCode: status, code, message });
  }
}

@Injectable()
export class AuditService {
  async record(tx: Tx, action: string, entityId: string, details: Prisma.InputJsonObject = {}) {
    await tx.auditLog.create({ data: { action, metadata: { ...details, entityId, operator } } });
  }
  get actor() {
    return operator;
  }
}
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}

@Injectable()
export class Requests {
  constructor(private readonly db: Database) {}
  execute(key: string, operation: string, input: object, write: (tx: Tx) => Promise<unknown>) {
    if (!key || !/^[A-Za-z0-9_.:-]{1,128}$/.test(key))
      throw new BadRequestException('Idempotency-Key inválida o ausente');
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(input, Object.keys(input).sort()))
      .digest('hex');
    return this.db.$transaction(
      async (tx) => {
        // Take the lock in its own statement. The next READ COMMITTED snapshot sees the winner.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
        const previous = await tx.financialRequest.findUnique({ where: { key } });
        if (previous) {
          if (previous.operation !== operation || previous.fingerprint !== fingerprint)
            throw new ConflictException('Clave reutilizada con otra solicitud');
          return previous.response;
        }
        const response = serialize(await write(tx)) as Prisma.InputJsonObject;
        await tx.financialRequest.create({ data: { key, operation, fingerprint, response } });
        return response;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 15000,
        maxWait: 5000,
      },
    );
  }
}
@Global()
@Module({
  imports: [AuditModule],
  providers: [Database, Requests, PrivateGuard],
  exports: [Database, Requests, PrivateGuard, AuditModule],
})
export class CoreModule {}

export function required<T>(row: T | null | undefined): T {
  if (!row) throw new NotFoundException('Registro inexistente');
  return row;
}
