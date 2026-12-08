import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const UUID_OR_NONE =
  /^(none|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

export class AdoptionListQueryDto {
  @ApiPropertyOptional({ description: 'Onboarding branch id, or `none`' })
  @IsOptional()
  @Matches(UUID_OR_NONE)
  branch?: string;

  @ApiPropertyOptional({ enum: ['NO_APP', 'INACTIVE_30D'] })
  @IsOptional()
  @IsIn(['NO_APP', 'INACTIVE_30D'])
  state?: 'NO_APP' | 'INACTIVE_30D';

  @ApiPropertyOptional({ description: 'Firm name or code' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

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
