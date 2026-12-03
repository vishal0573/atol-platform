import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class AnalysisQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional({ description: 'Include own-fleet internal rates (default off)' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  includeInternal?: boolean;
}

export class SeasonalQueryDto extends AnalysisQueryDto {
  @ApiPropertyOptional({
    default: 2,
    minimum: 1,
    maximum: 3,
    description: 'Calendar years back, including this one',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3)
  years?: number;
}

export enum AnalysisBy {
  region = 'region',
  zone = 'zone',
  branch = 'branch',
  broker = 'broker',
  route = 'route',
}

export class SummaryQueryDto extends AnalysisQueryDto {
  @ApiProperty({ enum: AnalysisBy }) @IsEnum(AnalysisBy) by: AnalysisBy;
  @ApiPropertyOptional({ description: 'IST day; default 12 months back' })
  @IsOptional()
  @Matches(DAY)
  from?: string;
  @ApiPropertyOptional({ description: 'IST day, included; default today' })
  @IsOptional()
  @Matches(DAY)
  to?: string;
}

export class ExceptionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(bool) @IsBoolean() includeInternal?: boolean;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) to?: string;
  @ApiPropertyOptional({
    description: 'Standard deviations; default the setting (2)',
    minimum: 1,
    maximum: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5)
  sigma?: number;
}
