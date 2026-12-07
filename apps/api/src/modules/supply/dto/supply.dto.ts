import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { IsGstin, IsIndianMobile, Trim, Upper } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export enum VendorTypeDto {
  OWNER = 'OWNER',
  BROKER = 'BROKER',
  BROKER_OWNER = 'BROKER_OWNER',
}
export enum VendorStatusDto {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
  BLACKLISTED = 'BLACKLISTED',
}
export enum AppStatusDto {
  NOT_INVITED = 'NOT_INVITED',
  INVITED = 'INVITED',
  INSTALLED = 'INSTALLED',
  ACTIVE = 'ACTIVE',
}
export enum LanguageDto {
  EN = 'EN',
  HI = 'HI',
}
export enum FleetStatusDto {
  AVAILABLE = 'AVAILABLE',
  ON_TRIP = 'ON_TRIP',
  MAINTENANCE = 'MAINTENANCE',
}

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

// ----------------------------------------------------------------- vendors
export class VendorContactInputDto {
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @Trim()
  @IsIndianMobile()
  mobile: string;

  /** Defaults to the mobile number. */
  @IsOptional()
  @Trim()
  @IsIndianMobile()
  whatsapp?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  /** WhatsApp / SMS consent given by the contact. Required before any message is sent (ATOL-301). */
  @IsOptional()
  @IsBoolean()
  consent?: boolean;
}

export class UpdateVendorContactDto {
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Trim()
  @IsIndianMobile()
  mobile?: string;

  @IsOptional()
  @Trim()
  @IsIndianMobile()
  whatsapp?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  /** true records opt-in now; false records an opt-out now. */
  @IsOptional()
  @IsBoolean()
  consent?: boolean;
}

export class CreateVendorDto {
  @IsEnum(VendorTypeDto)
  type: VendorTypeDto;

  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  firm: string;

  @IsOptional()
  @Trim()
  @Upper()
  @IsGstin()
  gstin?: string;

  @IsOptional()
  @Trim()
  @Upper()
  @Matches(PAN)
  pan?: string;

  @IsOptional()
  @IsUUID()
  baseLocationId?: string;

  @IsOptional()
  @IsUUID()
  onboardingBranchId?: string;

  @IsOptional()
  @IsEnum(LanguageDto)
  language?: LanguageDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => VendorContactInputDto)
  contacts: VendorContactInputDto[];
}

export class UpdateVendorDto {
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  firm?: string;

  @IsOptional()
  @Trim()
  @Upper()
  @IsGstin()
  gstin?: string;

  @IsOptional()
  @Trim()
  @Upper()
  @Matches(PAN)
  pan?: string;

  @IsOptional()
  @IsUUID()
  baseLocationId?: string;

  @IsOptional()
  @IsUUID()
  onboardingBranchId?: string;

  @IsOptional()
  @IsEnum(LanguageDto)
  language?: LanguageDto;

  /** Deactivate (false) or reactivate (true) without touching the lifecycle status. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class VendorListQueryDto extends PageQueryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(VendorTypeDto)
  type?: VendorTypeDto;

  @IsOptional()
  @IsEnum(VendorStatusDto)
  status?: VendorStatusDto;

  @IsOptional()
  @IsEnum(AppStatusDto)
  appStatus?: AppStatusDto;

  @IsOptional()
  @IsUUID()
  baseLocationId?: string;

  /** Vendors mapped to this route. */
  @IsOptional()
  @IsUUID()
  routeId?: string;
}

export class VendorActionDto {
  @IsOptional()
  @IsUUID()
  reasonCodeId?: string;

  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class VendorRouteInputDto {
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @IsOptional()
  @IsUUID()
  originRegionId?: string;

  @IsOptional()
  @IsUUID()
  destRegionId?: string;

  /** Empty or omitted = every vehicle type. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  vehicleTypeIds?: string[];

  @IsOptional()
  @IsUUID()
  approvedBranchId?: string;

  @IsOptional()
  @IsBoolean()
  isPreferred?: boolean;

  /** Also map the linked (or reverse) return route with the same settings. */
  @IsOptional()
  @IsBoolean()
  withReturn?: boolean;
}

export class PutVendorRoutesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => VendorRouteInputDto)
  routes: VendorRouteInputDto[];
}

export class PutVendorOwnersDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  ownerIds: string[];
}

// ----------------------------------------------------------------- vehicles and drivers
export class CreateVehicleDto {
  @Trim()
  @IsString()
  @MaxLength(20)
  regNo: string;

  @IsUUID()
  vehicleTypeId: string;

  @IsOptional()
  @IsUUID()
  ownerVendorId?: string;

  @IsOptional()
  @IsUUID()
  arrangedByVendorId?: string;

  @IsOptional()
  @IsBoolean()
  isOwnFleet?: boolean;

  @IsOptional()
  @IsUUID()
  homeBranchId?: string;

  @IsOptional()
  @IsUUID()
  currentLocationId?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  rcExpiry?: string;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;

  @IsOptional()
  @IsUUID()
  arrangedByVendorId?: string;

  @IsOptional()
  @IsUUID()
  homeBranchId?: string;

  @IsOptional()
  @IsUUID()
  currentLocationId?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  rcExpiry?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class VehicleListQueryDto extends PageQueryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(20)
  regNo?: string;

  @IsOptional()
  @IsUUID()
  ownerVendorId?: string;

  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isOwnFleet?: boolean;

  @IsOptional()
  @IsEnum(FleetStatusDto)
  status?: FleetStatusDto;

  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;

  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;

  /** `false` lists partner-added vehicles still waiting for staff verification (D-93). */
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  verified?: boolean;
}

export class CreateDriverDto {
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @Trim()
  @IsIndianMobile()
  mobile: string;

  @IsOptional()
  @Trim()
  @Upper()
  @IsString()
  @MaxLength(30)
  licenceNo?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  licenceExpiry?: string;

  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @IsOptional()
  @IsBoolean()
  isOwnFleet?: boolean;

  @IsOptional()
  @IsUUID()
  homeBranchId?: string;
}

export class UpdateDriverDto {
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Trim()
  @IsIndianMobile()
  mobile?: string;

  @IsOptional()
  @Trim()
  @Upper()
  @IsString()
  @MaxLength(30)
  licenceNo?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  licenceExpiry?: string;

  @IsOptional()
  @IsUUID()
  homeBranchId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class DriverListQueryDto extends PageQueryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isOwnFleet?: boolean;

  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;
}

// ----------------------------------------------------------------- own fleet
export class SetFleetStatusDto {
  @IsEnum(FleetStatusDto)
  status: FleetStatusDto;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsUUID()
  driverId?: string;

  /** Start of the window (default: now). */
  @IsOptional()
  @IsDateString()
  fromAt?: string;

  /** End of the window; omitted = until the next status change. */
  @IsOptional()
  @IsDateString()
  toAt?: string;

  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class FleetBoardQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  homeBranchId?: string;

  @IsOptional()
  @IsUUID()
  vehicleTypeId?: string;
}

export class MatchPreviewQueryDto {
  @IsUUID()
  fromLocationId: string;

  @IsUUID()
  toLocationId: string;

  @IsUUID()
  vehicleTypeId: string;

  @IsUUID()
  branchId: string;

  /** ISO date-time (default: now). */
  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  approvedListOnly?: boolean;
}
