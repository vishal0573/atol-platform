import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';
import { PeriodQueryDto } from '../../analytics/dto/period.dto';

export enum DrillLevel {
  zone = 'zone',
  branch = 'branch',
  executive = 'executive',
}

export enum CompareMode {
  none = 'none',
  previous = 'previous',
  yearAgo = 'yearAgo',
  custom = 'custom',
}

export class DrillQueryDto extends PeriodQueryDto {
  @ApiPropertyOptional({
    enum: DrillLevel,
    default: 'zone',
    description:
      'Level to list: zones of the company, branches (of `zoneId`) or executives of `branchId`',
  })
  @IsOptional()
  @IsEnum(DrillLevel)
  level?: DrillLevel;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional({ enum: CompareMode, default: 'none' })
  @IsOptional()
  @IsEnum(CompareMode)
  compare?: CompareMode;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) compareFrom?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) compareTo?: string;
}

export enum HeatmapKind {
  volume = 'volume',
  rate = 'rate',
}

export class HeatmapQueryDto {
  @ApiPropertyOptional({ enum: HeatmapKind, default: 'volume' })
  @IsOptional()
  @IsEnum(HeatmapKind)
  kind?: HeatmapKind;
  @ApiPropertyOptional({ default: 24, maximum: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  months?: number;
  @ApiPropertyOptional({ default: 30, maximum: 100, description: 'Busiest routes to show' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  routes?: number;
  @ApiPropertyOptional({ description: 'Required for kind=rate' })
  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
}

export class TrendAlertsQueryDto {
  @ApiPropertyOptional({ default: 30, description: 'Days back' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}
