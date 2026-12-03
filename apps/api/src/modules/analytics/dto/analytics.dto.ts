import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ScopedPeriodQueryDto, toBool } from './period.dto';

export class EnquiryFunnelQueryDto extends ScopedPeriodQueryDto {
  @ApiPropertyOptional({
    enum: ['none', 'branch', 'region', 'zone', 'employee', 'month', 'day', 'type'],
  })
  @IsOptional()
  @IsIn(['none', 'branch', 'region', 'zone', 'employee', 'month', 'day', 'type'])
  groupBy?: 'none' | 'branch' | 'region' | 'zone' | 'employee' | 'month' | 'day' | 'type';

  @ApiPropertyOptional({ description: 'Enquiry types to leave out, e.g. CONTRACT,RFQ' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  excludeTypes?: string;
}

export class PlacementFunnelQueryDto extends ScopedPeriodQueryDto {
  @ApiPropertyOptional({ enum: ['none', 'branch', 'region', 'zone', 'employee', 'month', 'day'] })
  @IsOptional()
  @IsIn(['none', 'branch', 'region', 'zone', 'employee', 'month', 'day'])
  groupBy?: 'none' | 'branch' | 'region' | 'zone' | 'employee' | 'month' | 'day';

  @ApiPropertyOptional({
    enum: ['placements', 'vehicles'],
    default: 'placements',
    description: 'Unit of the success rate',
  })
  @IsOptional()
  @IsIn(['placements', 'vehicles'])
  unit?: 'placements' | 'vehicles';
}

export class VehicleShareQueryDto extends ScopedPeriodQueryDto {
  @ApiPropertyOptional({ enum: ['none', 'month', 'branch'] })
  @IsOptional()
  @IsIn(['none', 'month', 'branch'])
  groupBy?: 'none' | 'month' | 'branch';
}

export class LostBusinessQueryDto extends ScopedPeriodQueryDto {
  @ApiPropertyOptional({ enum: ['reason', 'client', 'month'], default: 'reason' })
  @IsOptional()
  @IsIn(['reason', 'client', 'month'])
  by?: 'reason' | 'client' | 'month';

  @ApiPropertyOptional({ enum: ['ENQUIRY_LOST', 'PLACEMENT_FAILED'], default: 'ENQUIRY_LOST' })
  @IsOptional()
  @IsIn(['ENQUIRY_LOST', 'PLACEMENT_FAILED'])
  kind?: 'ENQUIRY_LOST' | 'PLACEMENT_FAILED';
}

export class TargetsQueryDto {
  @ApiPropertyOptional({ description: 'Branch whose override to read (default: company targets)' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class SetTargetsDto {
  @ApiPropertyOptional({ description: 'Branch override; omit for the company target' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'null clears the target',
  })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsNumber()
  @Min(0)
  @Max(100)
  enquiryConversionPct?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'null clears the target',
  })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsNumber()
  @Min(0)
  @Max(100)
  placementSuccessPct?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 0,
    maximum: 100,
    description: 'null clears the target',
  })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsNumber()
  @Min(0)
  @Max(100)
  rateSentInTimePct?: number | null;
}

export class CommunicationCostQueryDto {
  @ApiPropertyOptional({ example: '2026-01' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  from?: string;
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
}

export { IsBoolean, Transform, toBool };
