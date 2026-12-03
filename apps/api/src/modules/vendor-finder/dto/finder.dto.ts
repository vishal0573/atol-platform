import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { toBool } from '../../analytics/dto/period.dto';

export const FINDER_SORTS = ['lowest', 'average', 'last', 'trips', 'score', 'name'] as const;
export type FinderSort = (typeof FINDER_SORTS)[number];

export class VendorFinderQueryDto extends PageQueryDto {
  @ApiProperty() @IsUUID() routeId!: string;
  @ApiProperty() @IsUUID() vehicleTypeId!: string;

  @ApiPropertyOptional({
    enum: [0, 1, 3, 6, 12],
    default: 3,
    description:
      'Calendar months: 0 = this month (month to date); N = this month and the N-1 before it for 1, else the N months before it plus this one',
  })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? value : Number(value)))
  @IsIn([0, 1, 3, 6, 12])
  months?: 0 | 1 | 3 | 6 | 12;

  @ApiPropertyOptional({ enum: ['OWNER', 'BROKER', 'BROKER_OWNER'] })
  @IsOptional()
  @IsEnum({ OWNER: 'OWNER', BROKER: 'BROKER', BROKER_OWNER: 'BROKER_OWNER' })
  vendorType?: 'OWNER' | 'BROKER' | 'BROKER_OWNER';

  @ApiPropertyOptional({ description: 'Firm name contains' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;

  @ApiPropertyOptional({ description: 'Only history of this branch (must be inside your scope)' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({
    description:
      'Also vendors of the return route and routes sharing an end in the same state, marked nearby',
  })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  nearby?: boolean;

  @ApiPropertyOptional({
    description:
      'Show blacklisted vendors, flagged (needs blacklist.view); otherwise they are left out',
  })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  includeBlacklisted?: boolean;

  @ApiPropertyOptional({ enum: FINDER_SORTS, default: 'lowest' })
  @IsOptional()
  @IsIn(FINDER_SORTS)
  rank?: FinderSort;
}

export class FinderContactDto {
  @ApiProperty({ enum: ['CALL', 'WHATSAPP'] })
  @IsEnum({ CALL: 'CALL', WHATSAPP: 'WHATSAPP' })
  channel!: 'CALL' | 'WHATSAPP';

  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleTypeId?: string;
}
