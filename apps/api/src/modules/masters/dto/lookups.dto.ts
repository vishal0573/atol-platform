import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim, Upper } from '../../../common/validation/decorators';
import { ReasonTypeDto } from './masters.dto';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

/** Common query of every `/lookups/*` endpoint. Active rows only unless `isActive=false` is asked for. */
export class LookupPageQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search text' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;
}

export class LookupBranchQueryDto extends LookupPageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;
}

export class LookupRegionQueryDto extends LookupPageQueryDto {}

export class LookupVehicleTypeQueryDto extends LookupPageQueryDto {
  @ApiPropertyOptional({ description: 'Code of the VEHICLE_CATEGORY option list' })
  @IsOptional()
  @Upper()
  @Matches(/^[A-Z0-9_]{2,30}$/)
  category?: string;
}

export class LookupReasonQueryDto extends LookupPageQueryDto {
  @ApiPropertyOptional({ enum: ReasonTypeDto })
  @IsOptional()
  @IsEnum(ReasonTypeDto)
  type?: ReasonTypeDto;
}

export class LookupRouteQueryDto extends LookupPageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  originId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  destinationId?: string;
}
