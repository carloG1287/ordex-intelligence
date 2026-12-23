import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { applyDecorators } from '@nestjs/common';
import { datePattern, moneyPattern, uuidPattern } from './domain';

const optional = () => ValidateIf((_o, v) => v !== undefined);
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
function calendar(required = false) {
  const config = { type: String, format: 'date', example: '2026-12-22' };
  return applyDecorators(
    required ? ApiProperty(config) : ApiPropertyOptional(config),
    ...(required ? [] : [optional()]),
    Matches(datePattern),
    IsISO8601({ strict: true }),
  );
}
function identifier(required = false) {
  const config = { type: String, format: 'uuid' };
  return applyDecorators(
    required ? ApiProperty(config) : ApiPropertyOptional(config),
    ...(required ? [] : [optional()]),
    Matches(uuidPattern),
  );
}
const money = () =>
  applyDecorators(
    ApiProperty({
      type: String,
      pattern: moneyPattern.source,
      example: '1000.00',
      description: 'USD positivo, exactamente dos decimales',
    }),
    Matches(moneyPattern),
  );
export class CutoffDto {
  @calendar() asOfDate?: string;
}
export class RangeDto extends CutoffDto {
  @calendar() startDate?: string;
  @calendar() endDate?: string;
  @identifier() branchId?: string;
}
export class MetricsDto extends RangeDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'SETTLED'] })
  @optional()
  @IsIn(['ACTIVE', 'SETTLED'])
  status?: string;
}
export class SeriesDto extends MetricsDto {
  @ApiPropertyOptional({ enum: ['day', 'week', 'month'], default: 'month' })
  @optional()
  @IsIn(['day', 'week', 'month'])
  granularity: 'day' | 'week' | 'month' = 'month';
}
export class PageDto extends RangeDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1, maximum: 100000 })
  @optional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
  @ApiPropertyOptional({ type: Number, default: 20, minimum: 1, maximum: 100 })
  @optional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
  @ApiPropertyOptional({ description: 'Buscar código, nombre, correo o referencia según recurso' })
  @optional()
  @trim()
  @IsString()
  @Length(1, 100)
  q?: string;
  @ApiPropertyOptional({ description: 'Estado aplicable al recurso' })
  @optional()
  @Matches(/^[A-Z_]{2,20}$/)
  status?: string;
  @ApiPropertyOptional({ description: 'Campo permitido del recurso' })
  @optional()
  @Matches(/^[a-zA-Z]{1,30}$/)
  sortBy?: string;
  @ApiPropertyOptional({ enum: ['asc', 'desc'] }) @optional() @IsIn(['asc', 'desc']) order?:
    | 'asc'
    | 'desc';
}
export class CustomerDto {
  @ApiProperty({ example: 'CLI-NEW-1' }) @trim() @Matches(/^[A-Za-z0-9_-]{1,32}$/) code!: string;
  @ApiProperty({ example: 'Cliente de prueba' }) @trim() @IsString() @Length(2, 120) name!: string;
  @ApiProperty({ example: 'persona@example.test' })
  @trim()
  @IsEmail()
  @Length(3, 254)
  email!: string;
  @identifier(true) branchId!: string;
}
export class UpdateCustomerDto extends PartialType(
  PickType(CustomerDto, ['name', 'email'] as const),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional() @optional() @IsBoolean() active?: boolean;
}
export class FinancingDto {
  @identifier(true) customerId!: string;
  @ApiProperty({ example: 'FIN-NEW-1' }) @trim() @Matches(/^[A-Za-z0-9_-]{1,32}$/) code!: string;
  @money() principal!: string;
  @ApiProperty({ example: 3, minimum: 1, maximum: 120 }) @IsInt() @Min(1) @Max(120) term!: number;
  @calendar(true) issuedOn!: string;
  @calendar() firstDueOn?: string;
}
export class PaymentDto {
  @identifier(true) financingId!: string;
  @ApiProperty({ example: 'REC-001' })
  @trim()
  @Matches(/^[A-Za-z0-9_./-]{1,64}$/)
  reference!: string;
  @money() amount!: string;
  @calendar() paidOn?: string;
}
export class ReversalDto {
  @ApiProperty({ example: 'Referencia incorrecta' })
  @trim()
  @IsString()
  @Length(3, 300)
  reason!: string;
  @calendar() reversedOn?: string;
}
