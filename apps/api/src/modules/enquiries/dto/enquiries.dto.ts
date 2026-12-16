import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

export enum EnquiryTypeDto {
  SINGLE = 'SINGLE',
  MULTIPLE = 'MULTIPLE',
  RFQ = 'RFQ',
  CONTRACT = 'CONTRACT',
}
export enum EnquiryDurationDto {
  IMMEDIATE = 'IMMEDIATE',
  M3 = 'M3',
  M6 = 'M6',
  M12 = 'M12',
  CUSTOM = 'CUSTOM',
}
export enum PriorityDto {
  NORMAL = 'NORMAL',
  URGENT = 'URGENT',
  CRITICAL = 'CRITICAL',
}
export enum EnquiryOutcomeDto {
  WON = 'WON',
  LOST = 'LOST',
  NO_RESPONSE = 'NO_RESPONSE',
}

export enum LoadTypeDto {
  FTL = 'FTL',
  PART_LOAD = 'PART_LOAD',
}
export enum CargoClassDto {
  STANDARD = 'STANDARD',
  ODC = 'ODC',
  OVERWEIGHT = 'OVERWEIGHT',
}

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class EnquiryLineDto {
  @ApiProperty() @IsUUID() routeId: string;
  @ApiProperty() @IsUUID() vehicleTypeId: string;
  @ApiProperty({ minimum: 1, maximum: 99 }) @IsInt() @Min(1) @Max(500) qty: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() loadingAt?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(100) material?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(999) weightT?: number;
  @ApiPropertyOptional({
    enum: LoadTypeDto,
    description: 'Full truck load or part load; default FTL',
  })
  @IsOptional()
  @IsEnum(LoadTypeDto)
  loadType?: LoadTypeDto;
  @ApiPropertyOptional({
    enum: CargoClassDto,
    description: 'ODC needs length, width, height and weight; OVERWEIGHT needs weight',
  })
  @IsOptional()
  @IsEnum(CargoClassDto)
  cargoClass?: CargoClassDto;
  @ApiPropertyOptional({ description: 'ODC cargo length, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(99.9)
  cargoLengthFt?: number;
  @ApiPropertyOptional({ description: 'ODC cargo width, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(99.9)
  cargoWidthFt?: number;
  @ApiPropertyOptional({ description: 'ODC cargo height, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(99.9)
  cargoHeightFt?: number;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(2000) specialNeeds?: string;
  @ApiPropertyOptional({ description: 'Intermediate stops [{locationId|name}]' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsObject({ each: true })
  stops?: Record<string, unknown>[];
  @ApiPropertyOptional({ description: 'Customer target rate in paise. Confidential (client_rate)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  targetRatePaise?: number;
}

export class ContractDto {
  @ApiPropertyOptional({ description: '1..60; implied by the 3/6/12 duration when omitted' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  months?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) monthlyQty?: number;
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @IsDateString() startOn?: string;
}

export class SchedulePostDto {
  @ApiProperty() @IsDateString() postAt: string;
}

export class CreateEnquiryDto {
  @ApiProperty({ enum: EnquiryTypeDto }) @IsEnum(EnquiryTypeDto) type: EnquiryTypeDto;
  @ApiPropertyOptional({ enum: EnquiryDurationDto })
  @IsOptional()
  @IsEnum(EnquiryDurationDto)
  duration?: EnquiryDurationDto;
  @ApiPropertyOptional({ enum: PriorityDto })
  @IsOptional()
  @IsEnum(PriorityDto)
  priority?: PriorityDto;
  @ApiProperty() @IsUUID() clientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientContactId?: string;
  @ApiPropertyOptional({ description: 'Owning branch; defaults to the caller home branch' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
  @ApiPropertyOptional({ type: [EnquiryLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => EnquiryLineDto)
  lines?: EnquiryLineDto[];
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContractDto)
  contract?: ContractDto;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(2000) remarks?: string;
  @ApiPropertyOptional({ description: 'Never shown to brokers' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  internalRemarks?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() quoteDeadlineAt?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() sourceEmailThreadId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SchedulePostDto)
  schedule?: SchedulePostDto;
}

/** Edit: same shape, every part optional; `lines` replaces the whole set. Needs If-Match (or `version`). */
export class UpdateEnquiryDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) version?: number;
  @ApiPropertyOptional({
    description: 'Change the client; DRAFT only (the Team app continues a copied draft)',
  })
  @IsOptional()
  @IsUUID()
  clientId?: string;
  @ApiPropertyOptional({ enum: EnquiryTypeDto })
  @IsOptional()
  @IsEnum(EnquiryTypeDto)
  type?: EnquiryTypeDto;
  @ApiPropertyOptional({ enum: EnquiryDurationDto })
  @IsOptional()
  @IsEnum(EnquiryDurationDto)
  duration?: EnquiryDurationDto;
  @ApiPropertyOptional({ enum: PriorityDto })
  @IsOptional()
  @IsEnum(PriorityDto)
  priority?: PriorityDto;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientContactId?: string;
  @ApiPropertyOptional({ type: [EnquiryLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => EnquiryLineDto)
  lines?: EnquiryLineDto[];
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContractDto)
  contract?: ContractDto;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(2000) remarks?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  internalRemarks?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() quoteDeadlineAt?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
}

export class VersionedDto {
  @ApiPropertyOptional({ description: 'Alternative to the If-Match header' })
  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}

export class PostEnquiryDto extends VersionedDto {
  @ApiPropertyOptional({
    description: 'Recipient keys (VENDOR:id, BRANCH:id, EMPLOYEE:id) removed in the review step',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  removeRecipientKeys?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  addVendorIds?: string[];
  @ApiPropertyOptional({
    description: 'Warnings the user accepted, e.g. DUPLICATE',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  confirm?: string[];
  @ApiPropertyOptional({ description: 'Reason when posting despite a duplicate warning' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  duplicateReason?: string;
}

export class ScheduleEnquiryDto extends VersionedDto {
  @ApiProperty() @IsDateString() postAt: string;
}

export class PauseDto extends VersionedDto {
  @ApiProperty() @IsUUID() reasonCodeId: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class ExtendDeadlineDto extends VersionedDto {
  @ApiProperty() @IsDateString() quoteDeadlineAt: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) reason?: string;
}

export class RateSentDto extends VersionedDto {
  @ApiPropertyOptional({
    description: 'Rate quoted to the client, paise. Confidential (client_rate)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  clientRatePaise?: number;
  @ApiPropertyOptional({
    description: 'Defaults to now; not before the first quote, not in the future',
  })
  @IsOptional()
  @IsDateString()
  sentAt?: string;
  @ApiPropertyOptional({ example: 'WHATSAPP' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(20)
  channel?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) note?: string;
}

export class CloseEnquiryDto extends VersionedDto {
  @ApiProperty({ enum: EnquiryOutcomeDto }) @IsEnum(EnquiryOutcomeDto) outcome: EnquiryOutcomeDto;
  @ApiPropertyOptional({
    description:
      'Required (LOST/CLOSE reason); defaults to "rate not updated" for RATE_NOT_UPDATED',
  })
  @IsOptional()
  @IsUUID()
  reasonCodeId?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class ReopenDto extends VersionedDto {
  @ApiProperty() @Trim() @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

export class CancelEnquiryDto extends VersionedDto {
  @ApiProperty() @IsUUID() reasonCodeId: string;
  @ApiPropertyOptional({ description: 'Confirm cancelling although a quote is already SELECTED' })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class ConvertLineDto {
  @ApiProperty() @IsUUID() enquiryLineId: string;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) qty: number;
  @ApiPropertyOptional({ description: 'Defaults to the line loading time' })
  @IsOptional()
  @IsDateString()
  loadingAt?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) loadingPoint?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) unloadingPoint?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() quoteDeadlineAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deadlineAt?: string;
}

export class ConvertEnquiryDto extends VersionedDto {
  @ApiProperty({ type: [ConvertLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ConvertLineDto)
  lines: ConvertLineDto[];
}

export class AddRecipientsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  vendorIds: string[];
}

export class DuplicateCheckDto {
  @ApiProperty() @IsUUID() clientId: string;
  @ApiProperty() @IsUUID() routeId: string;
  @ApiProperty() @IsUUID() vehicleTypeId: string;
  @ApiProperty() @IsDateString() date: string;
}

export class EnquiryListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Comma list of EnquiryStatus' })
  @IsOptional()
  @IsString()
  status?: string;
  @ApiPropertyOptional({ enum: EnquiryTypeDto })
  @IsOptional()
  @IsEnum(EnquiryTypeDto)
  type?: EnquiryTypeDto;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ description: 'Number or client name' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;
  @ApiPropertyOptional({
    description: 'true = flagged: status RATE_NOT_UPDATED or rate sent late (funnel filter)',
  })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  rateNotUpdated?: boolean;
}

export class FunnelQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

export class RecipientListQueryDto {
  @ApiPropertyOptional({ description: 'Keys to leave out of a preview' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value))
  @IsArray()
  @IsString({ each: true })
  exclude?: string[];
}
