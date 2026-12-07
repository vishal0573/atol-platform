import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

export enum AvailabilityDto {
  NOW = 'NOW',
  FROM_DATE = 'FROM_DATE',
  NOT_AVAILABLE = 'NOT_AVAILABLE',
}

/** Sources staff may record on a vendor's behalf (doc 03: PHONE, WA_REPLY, EXCEL). */
export enum AssistedSourceDto {
  PHONE = 'PHONE',
  WA_REPLY = 'WA_REPLY',
  EXCEL = 'EXCEL',
}

class QuoteFields {
  @ApiPropertyOptional({ description: 'Vehicle line of an enquiry (required when it has several)' })
  @IsOptional()
  @IsUUID()
  enquiryLineId?: string;
  @ApiPropertyOptional({ description: 'Only when quoting a different vehicle type' })
  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;
  @ApiProperty({ description: 'Rate per vehicle in paise (max quote.maxRatePaise)' })
  @IsInt()
  @Min(1)
  @Max(10_000_000_000)
  ratePaise: number;
  @ApiPropertyOptional({ description: 'Second part of the rate, paise' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000_000)
  rate2Paise?: number;
  @ApiPropertyOptional({ description: 'Vehicles offered; default = required, capped at required' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  qtyAvailable?: number;
  @ApiPropertyOptional({ enum: AvailabilityDto, default: 'NOW' })
  @IsOptional()
  @IsEnum(AvailabilityDto)
  availability?: AvailabilityDto;
  @ApiPropertyOptional() @IsOptional() @IsDateString() availableAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validTill?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) remarks?: string;
}

export class SubmitQuoteDto extends QuoteFields {
  @ApiPropertyOptional() @IsOptional() @IsUUID() placementId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
  @ApiPropertyOptional({
    description: 'Client UUID of the action (offline outbox); makes retries idempotent',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientRequestId?: string;
}

export class AssistedQuoteDto extends SubmitQuoteDto {
  @ApiProperty({ description: 'The vendor the rate is entered for (on behalf of)' })
  @IsUUID()
  vendorId: string;
  @ApiProperty({ enum: AssistedSourceDto })
  @IsEnum(AssistedSourceDto)
  source: AssistedSourceDto;
  @ApiPropertyOptional({ description: 'Call note or the WhatsApp text the rate was read from' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class UpdateQuoteDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10_000_000_000) ratePaise?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10_000_000_000) rate2Paise?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(500) qtyAvailable?: number;
  @ApiPropertyOptional({ enum: AvailabilityDto })
  @IsOptional()
  @IsEnum(AvailabilityDto)
  availability?: AvailabilityDto;
  @ApiPropertyOptional() @IsOptional() @IsDateString() availableAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() validTill?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) remarks?: string;
  @ApiPropertyOptional({
    description: 'Current revisionNo the client saw; a stale value is VERSION_CONFLICT',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  revisionNo?: number;
  @ApiPropertyOptional({ description: 'Why (staff edits)' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class DeclineQuoteDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() placementId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryLineId?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(200) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) clientRequestId?: string;
}

export class WithdrawQuoteDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(200) reason?: string;
}

export class SelectQuoteDto {
  @ApiPropertyOptional({
    description: 'Vehicles to take from this quote (default 1, at most offered)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  qty?: number;
  @ApiPropertyOptional({
    description: 'Late-quote reason code (M02 LATE_QUOTE); required for a late quote',
  })
  @IsOptional()
  @IsUUID()
  reasonCodeId?: string;
  @ApiPropertyOptional({
    description:
      'Why a costlier quote is chosen (at least 5 characters); required when the quote is above the cheapest by more than the configured variance',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  remarks?: string;
}

export class GridQueryDto {
  @ApiPropertyOptional({
    description: 'Include withdrawn and declined rows (excluded from the summary)',
  })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  includeInactive?: boolean;
  @ApiPropertyOptional({ description: 'Only late quotes' })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  lateOnly?: boolean;
}

export class MyQuotesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: 'SUBMITTED, SELECTED, NOT_SELECTED, WITHDRAWN, DECLINED, EXPIRED',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  status?: string;
}
