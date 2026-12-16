import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { CargoClassDto } from '../../enquiries/dto/enquiries.dto';
import { IsGstin, IsIndianMobile, IsPin, Trim, Upper } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export enum ReasonTypeDto {
  CANCEL = 'CANCEL',
  FAIL = 'FAIL',
  LOST = 'LOST',
  BLACKLIST = 'BLACKLIST',
  LATE_QUOTE = 'LATE_QUOTE',
  CLOSE = 'CLOSE',
  BACKOUT = 'BACKOUT',
  PAUSE = 'PAUSE',
}
export enum LanguageDto {
  EN = 'EN',
  HI = 'HI',
}

class ActiveFilter extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search text' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;
}

// ----------------------------------------------------------------- locations
export class CreateLocationDto {
  @ApiProperty({ example: 'Bengaluru' })
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'Karnataka' })
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  state: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(100)
  district?: string;

  @ApiPropertyOptional({ example: '560001' })
  @IsOptional()
  @Trim()
  @IsPin()
  pin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(6)
  @Max(38)
  lat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(68)
  @Max(98)
  lng?: number;

  @ApiPropertyOptional({ type: [String], example: ['Bangalore'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  aliases?: string[];

  @ApiPropertyOptional({ description: 'Create even if a similarly spelt location exists' })
  @IsOptional()
  @IsBoolean()
  confirmSimilar?: boolean;
}

export class UpdateLocationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  state?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(100)
  district?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsPin()
  pin?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(6)
  @Max(38)
  lat?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(68)
  @Max(98)
  lng?: number | null;

  @ApiPropertyOptional({ type: [String], description: 'Replaces the full alias list' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  aliases?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class LocationListQueryDto extends ActiveFilter {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(60)
  state?: string;
}

// ----------------------------------------------------------------- pincodes
export class PinParamDto {
  @ApiProperty({ example: '400001' })
  @IsPin()
  pin: string;
}

// ----------------------------------------------------------------- routes
export class CreateRouteDto {
  @ApiProperty()
  @IsUUID()
  originId: string;

  @ApiProperty()
  @IsUUID()
  destinationId: string;

  @ApiPropertyOptional({ type: [String], description: 'Ordered stops, at most 5' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  stopLocationIds?: string[];

  @ApiPropertyOptional({ description: 'Also create (and link) the reverse route' })
  @IsOptional()
  @IsBoolean()
  createReturn?: boolean;

  @ApiPropertyOptional({ description: 'Manual distance in km (source becomes MANUAL)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(6000)
  distanceKm?: number;

  @ApiPropertyOptional({ nullable: true, description: 'Typical transit time in days, 0-30' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  transitDays?: number | null;

  @ApiPropertyOptional({ description: 'Also send requirements to return-route vendors' })
  @IsOptional()
  @IsBoolean()
  notifyReturnVendors?: boolean;
}

export class UpdateRouteDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  returnRouteId?: string | null;

  @ApiPropertyOptional({ description: 'Manual override; 0-6000 km; source becomes MANUAL' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(6000)
  distanceKm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ nullable: true, description: 'Typical transit time in days, 0-30' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  transitDays?: number | null;

  @ApiPropertyOptional({ description: 'Also send requirements to return-route vendors' })
  @IsOptional()
  @IsBoolean()
  notifyReturnVendors?: boolean;
}

export class PutStopsDto {
  @ApiProperty({ type: [String], description: 'Ordered location ids, at most 5' })
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  locationIds: string[];
}

export class RouteListQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  originId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  destinationId?: string;

  @ApiPropertyOptional({ description: 'City name or alias at either end' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;
}

export class ResolveRouteDto {
  @ApiProperty()
  @IsUUID()
  originId: string;

  @ApiProperty()
  @IsUUID()
  destinationId: string;
}

export class DistanceQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  refresh?: boolean;
}

// ----------------------------------------------------------------- vehicle types
export class CreateVehicleTypeDto {
  @ApiProperty({ example: 'CONTAINER', description: 'Code of the VEHICLE_CATEGORY option list' })
  @Upper()
  @Matches(/^[A-Z0-9_]{2,30}$/)
  category: string;

  @ApiProperty({ example: '32ft SXL' })
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional({ example: 32 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(80)
  lengthFt?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(40)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(20)
  axle?: string;

  @ApiPropertyOptional({ example: 20, description: 'Tonnes, up to 1 decimal' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.5)
  @Max(200)
  capacityT?: number;

  @ApiPropertyOptional({ example: 8, description: 'Body width, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(99.9)
  widthFt?: number;

  @ApiPropertyOptional({ example: 8, description: 'Body height, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(99.9)
  heightFt?: number;

  @ApiPropertyOptional({
    enum: CargoClassDto,
    description: 'Heaviest class this vehicle type carries (pickup to low-bed); default STANDARD',
  })
  @IsOptional()
  @IsEnum(CargoClassDto)
  cargoClass?: CargoClassDto;

  @ApiPropertyOptional({
    description: 'Create even if a near-duplicate ("32 ft" vs "32ft") exists',
  })
  @IsOptional()
  @IsBoolean()
  confirmSimilar?: boolean;
}

export class UpdateVehicleTypeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(80)
  lengthFt?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(40)
  body?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(20)
  axle?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.5)
  @Max(200)
  capacityT?: number | null;

  @ApiPropertyOptional({ example: 8, nullable: true, description: 'Body width, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(99.9)
  widthFt?: number | null;

  @ApiPropertyOptional({ example: 8, nullable: true, description: 'Body height, feet' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(99.9)
  heightFt?: number | null;

  @ApiPropertyOptional({
    enum: CargoClassDto,
    description: 'Heaviest class this vehicle type carries (pickup to low-bed); default STANDARD',
  })
  @IsOptional()
  @IsEnum(CargoClassDto)
  cargoClass?: CargoClassDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  confirmSimilar?: boolean;
}

export class VehicleTypeListQueryDto extends ActiveFilter {
  @ApiPropertyOptional({ description: 'Code of the VEHICLE_CATEGORY option list' })
  @IsOptional()
  @Upper()
  @Matches(/^[A-Z0-9_]{2,30}$/)
  category?: string;
}

// ----------------------------------------------------------------- reason codes
export class CreateReasonCodeDto {
  @ApiProperty({ enum: ReasonTypeDto })
  @IsEnum(ReasonTypeDto)
  type: ReasonTypeDto;

  @ApiProperty({ example: 'NO_SHOW' })
  @Upper()
  @Matches(/^[A-Z0-9_]{2,40}$/)
  code: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label: string;

  @ApiProperty({ description: 'Hindi label (required: reasons are shown in both languages)' })
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  labelHi: string;
}

export class UpdateReasonCodeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  labelHi?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReasonCodeListQueryDto extends ActiveFilter {
  @ApiPropertyOptional({ enum: ReasonTypeDto })
  @IsOptional()
  @IsEnum(ReasonTypeDto)
  type?: ReasonTypeDto;
}

// ----------------------------------------------------------------- clients
export class ClientContactInputDto {
  @ApiProperty()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsIndianMobile()
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
  @MaxLength(120)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class UpdateClientContactDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsIndianMobile()
  mobile?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
  @MaxLength(120)
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateClientDto {
  @ApiProperty()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Upper()
  @Matches(/^[A-Z0-9_-]{2,20}$/)
  code?: string;

  @ApiPropertyOptional({ example: '27AAPFU0939F1ZV' })
  @IsOptional()
  @Upper()
  @IsGstin()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cityId?: string;

  @ApiPropertyOptional({ description: 'Must be an active Marketing employee' })
  @IsOptional()
  @IsUUID()
  accountOwnerId?: string;

  @ApiPropertyOptional({ enum: LanguageDto })
  @IsOptional()
  @IsEnum(LanguageDto)
  defaultLanguage?: LanguageDto;

  @ApiPropertyOptional({ type: [ClientContactInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ClientContactInputDto)
  contacts?: ClientContactInputDto[];

  @ApiPropertyOptional({
    description: 'Create although a client with the same name and city exists',
  })
  @IsOptional()
  @IsBoolean()
  confirmDuplicate?: boolean;
}

export class UpdateClientDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Upper()
  @Matches(/^[A-Z0-9_-]{2,20}$/)
  code?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Upper()
  @IsGstin()
  gstin?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  cityId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  accountOwnerId?: string | null;

  @ApiPropertyOptional({ enum: LanguageDto })
  @IsOptional()
  @IsEnum(LanguageDto)
  defaultLanguage?: LanguageDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ClientListQueryDto extends ActiveFilter {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountOwnerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cityId?: string;
}
