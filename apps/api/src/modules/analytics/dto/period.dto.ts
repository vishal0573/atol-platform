import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { PERIOD_PRESETS, PeriodPreset } from '../domain/period';

export const toBool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

/** Report period: a preset (default month to date) or a custom IST day range (max 24 months). */
export class PeriodQueryDto {
  @ApiPropertyOptional({ enum: PERIOD_PRESETS, default: 'mtd' })
  @IsOptional()
  @IsEnum(PERIOD_PRESETS)
  period?: PeriodPreset;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'IST day, YYYY-MM-DD' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'IST day, YYYY-MM-DD (included)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}

export class ScopedPeriodQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiPropertyOptional({ description: 'Employee (marketing person / owner)' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export { IsBoolean, Transform };
