import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { PeriodQueryDto } from '../../analytics/dto/period.dto';
import { WA_RESPONSE_METRICS, type WaResponseMetric } from '../domain/wa-response';

const UUID_OR_NONE =
  /^(none|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

/** Period (IST days) and an optional branch filter. */
export class WaResponseQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
}

/** Drill-down: the conversations behind one number. `person` / `branch` are an id, or `none` for unassigned. */
export class WaResponseListQueryDto extends WaResponseQueryDto {
  @ApiPropertyOptional({ enum: WA_RESPONSE_METRICS, default: 'all' })
  @IsOptional()
  @IsIn(WA_RESPONSE_METRICS)
  metric?: WaResponseMetric;

  @ApiPropertyOptional({ description: 'Employee id, or `none` for conversations without an owner' })
  @IsOptional()
  @Matches(UUID_OR_NONE)
  person?: string;

  @ApiPropertyOptional({ description: 'Branch id, or `none` for conversations without a branch' })
  @IsOptional()
  @Matches(UUID_OR_NONE)
  branch?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 25, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 25;
}
