import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { toBool } from '../../analytics/dto/period.dto';

export const REGISTER_NAMES = [
  'enquiries',
  'placements',
  'failed-placements',
  'lost-business',
  'quotes',
] as const;
export type RegisterName = (typeof REGISTER_NAMES)[number];

export const ENQUIRY_STAGES = [
  'received',
  'goodRate',
  'rateSentInTime',
  'rateSentLate',
  'rateNotUpdated',
  'converted',
  'closedWon',
  'closedLost',
  'noResponse',
  'cancelled',
] as const;
export type EnquiryStage = (typeof ENQUIRY_STAGES)[number];

export const PLACEMENT_STAGES = [
  'requested',
  'placed',
  'partial',
  'failed',
  'cancelled',
  'open',
] as const;
export type PlacementStage = (typeof PLACEMENT_STAGES)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Filters shared by the five registers (and produced by dashboard / funnel drill-downs, so a tile and the list behind it
 * use the same names). Dates are IST days, both ends included. Comma lists for `status`, `type`, `excludeTypes`.
 */
export class RegisterQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @Matches(DAY) from?: string;
  @ApiPropertyOptional({ example: '2026-12-31' }) @IsOptional() @Matches(DAY) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiPropertyOptional({ description: 'Owner employee (marketing person / placement owner)' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
  @ApiPropertyOptional({ description: 'User who created the record' })
  @IsOptional()
  @IsUUID()
  creatorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() reasonId?: string;
  @ApiPropertyOptional({ description: 'Reason code, e.g. RATE_NOT_UPDATED' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  reasonCode?: string;
  @ApiPropertyOptional({ description: 'Comma list of statuses' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  status?: string;
  @ApiPropertyOptional({
    description: 'Comma list of enquiry types (SINGLE, MULTIPLE, RFQ, CONTRACT)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  type?: string;
  @ApiPropertyOptional({
    description: 'Comma list of enquiry types to leave out, e.g. CONTRACT,RFQ',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  excludeTypes?: string;
  @ApiPropertyOptional({ enum: ['WON', 'LOST', 'NO_RESPONSE'] })
  @IsOptional()
  @IsIn(['WON', 'LOST', 'NO_RESPONSE'])
  outcome?: 'WON' | 'LOST' | 'NO_RESPONSE';
  @ApiPropertyOptional({
    description:
      'Funnel stage (the list behind a funnel figure). Enquiry registers: ' +
      ENQUIRY_STAGES.join(', ') +
      '; placement registers: ' +
      PLACEMENT_STAGES.join(', '),
  })
  @IsOptional()
  @IsIn([...ENQUIRY_STAGES, ...PLACEMENT_STAGES])
  stage?: string;
  @ApiPropertyOptional({
    description: 'Enquiry / placement number (quote register) or search text',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
  @ApiPropertyOptional({ description: 'Flagged: rate not updated or sent late (enquiry register)' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  flagged?: boolean;
  @ApiPropertyOptional({ description: 'Placements marked overdue' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  overdue?: boolean;
  @ApiPropertyOptional({ description: 'Quote source (APP, FLOW, LINK, PHONE, WA_REPLY, EXCEL)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  source?: string;
}

export class RegisterExportQueryDto extends RegisterQueryDto {
  @ApiPropertyOptional({ enum: ['xlsx', 'csv'], default: 'xlsx' })
  @IsOptional()
  @IsEnum({ xlsx: 'xlsx', csv: 'csv' })
  format?: 'xlsx' | 'csv';
}
