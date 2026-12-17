import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { IsIndianMobile, Trim } from '../../../common/validation/decorators';
import {
  CargoClassDto,
  LoadTypeDto,
  PriorityDto,
  VersionedDto,
} from '../../enquiries/dto/enquiries.dto';

export enum AllocationSourceDto {
  OWN_FLEET = 'OWN_FLEET',
  OWNER = 'OWNER',
  BROKER = 'BROKER',
  BROKER_OWNER = 'BROKER_OWNER',
}

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

class PlacementBase {
  @ApiPropertyOptional({ enum: PriorityDto })
  @IsOptional()
  @IsEnum(PriorityDto)
  priority?: PriorityDto;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) loadingPoint?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) unloadingPoint?: string;
  @ApiPropertyOptional({ description: 'Defaults to posting time + placement quote timer' })
  @IsOptional()
  @IsDateString()
  quoteDeadlineAt?: string;
  @ApiPropertyOptional({
    description: 'Placement deadline; defaults to reporting time minus 1 hour',
  })
  @IsOptional()
  @IsDateString()
  deadlineAt?: string;
  @ApiPropertyOptional({ description: 'Paise. Confidential (client_rate)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  clientRatePaise?: number;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(2000) remarks?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  internalRemarks?: string;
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
  @ApiPropertyOptional({ description: 'Cargo weight, tonnes; null clears it', nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999)
  cargoWeightT?: number | null;
}

export class CreatePlacementDto extends PlacementBase {
  @ApiPropertyOptional({
    description: 'Source enquiry (optional, Q-04); prefills nothing server-side beyond the link',
  })
  @IsOptional()
  @IsUUID()
  enquiryId?: string;
  @ApiProperty() @IsUUID() clientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiProperty() @IsUUID() routeId: string;
  @ApiProperty() @IsUUID() vehicleTypeId: string;
  @ApiProperty({ minimum: 1, maximum: 500 }) @IsInt() @Min(1) @Max(500) qtyRequired: number;
  @ApiProperty() @IsDateString() loadingAt: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
  @ApiPropertyOptional({
    description: 'Post straight after creating (recipient review defaults: nobody removed)',
  })
  @IsOptional()
  @IsBoolean()
  postNow?: boolean;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  removeRecipientKeys?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  addVendorIds?: string[];
  @ApiPropertyOptional({
    type: [String],
    description: 'Accepted warnings: NO_VENDOR_MATCH, REPORTING_BEFORE_QUOTE_DEADLINE, DUPLICATE',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  confirm?: string[];
}

export class UpdatePlacementDto extends PlacementBase {
  @ApiPropertyOptional() @IsOptional() @IsDateString() loadingAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) version?: number;
  @ApiPropertyOptional({ description: 'Draft only' }) @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional({ description: 'Draft only' })
  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(500) qtyRequired?: number;
}

export class PostPlacementDto extends VersionedDto {
  @ApiPropertyOptional({ type: [String] })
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
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  confirm?: string[];
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) duplicateReason?: string;
}

export class AllocateDto {
  @ApiProperty({ enum: AllocationSourceDto })
  @IsEnum(AllocationSourceDto)
  source: AllocationSourceDto;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() quoteId?: string;
  @ApiPropertyOptional({
    description: 'Vehicles to allocate to this vendor (one line each); default 1',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  qty?: number;
  @ApiPropertyOptional({ description: 'Own-fleet vehicle id' })
  @IsOptional()
  @IsUUID()
  vehicleId?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(20) vehicleRegNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() driverId?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(100) driverName?: string;
  @ApiPropertyOptional() @IsOptional() @IsIndianMobile() driverMobile?: string;
  @ApiPropertyOptional({ description: 'Agreed vendor rate (internal rate for own fleet), paise' })
  @IsOptional()
  @IsInt()
  @Min(1)
  ratePaise?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() reportingAt?: string;
  @ApiPropertyOptional({ description: 'Reason to override the vehicle-already-allocated warning' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  overrideReason?: string;
}

export class UpdateAllocationDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(20) vehicleRegNo?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() driverId?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(100) driverName?: string;
  @ApiPropertyOptional() @IsOptional() @IsIndianMobile() driverMobile?: string;
  @ApiPropertyOptional({ description: 'Staff only' })
  @IsOptional()
  @IsInt()
  @Min(1)
  ratePaise?: number;
  @ApiPropertyOptional({ description: 'Staff only' })
  @IsOptional()
  @IsDateString()
  reportingAt?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) overrideReason?: string;
}

export class VendorLineDetailsDto {
  @ApiProperty() @Trim() @IsString() @MaxLength(20) @Matches(/\S/) vehicleRegNo: string;
  @ApiProperty() @Trim() @IsString() @MaxLength(100) driverName: string;
  @ApiProperty() @IsIndianMobile() driverMobile: string;
}

export class ConfirmAllocationDto extends UpdateAllocationDto {}

export class BackOutDto {
  @ApiProperty() @IsUUID() reasonCodeId: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class CompletePlacementDto extends VersionedDto {
  @ApiPropertyOptional({
    description: 'Required when completing with vehicles still pending (partial)',
  })
  @IsOptional()
  @IsUUID()
  reasonCodeId?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class FailPlacementDto extends VersionedDto {
  @ApiProperty() @IsUUID() reasonCodeId: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class CancelPlacementDto extends VersionedDto {
  @ApiProperty({ description: 'CANCEL or LOST reason (LOST = the client gave the load elsewhere)' })
  @IsUUID()
  reasonCodeId: string;
  @ApiPropertyOptional({ description: 'Required when vehicles are already CONFIRMED' })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
}

export class ExtendPlacementDto extends VersionedDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() deadlineAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() quoteDeadlineAt?: string;
  @ApiProperty() @Trim() @IsString() @MaxLength(300) reason: string;
}

export class PlacementListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Comma list of PlacementStatus' })
  @IsOptional()
  @IsString()
  status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional({ description: 'Only placements I own' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  mine?: boolean;
  @ApiPropertyOptional({ description: 'Only overdue (red) placements' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  overdue?: boolean;
}

export class VendorRequirementListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['ENQUIRY', 'PLACEMENT'] })
  @IsOptional()
  @IsEnum({ ENQUIRY: 'ENQUIRY', PLACEMENT: 'PLACEMENT' })
  kind?: 'ENQUIRY' | 'PLACEMENT';
  @ApiPropertyOptional({ description: 'Only requirements still open' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  open?: boolean;
}
