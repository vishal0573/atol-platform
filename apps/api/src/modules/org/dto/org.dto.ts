import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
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
import {
  IsHm,
  IsIndianMobile,
  IsIndianPhone,
  Trim,
  Upper,
} from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export enum ScopeTypeDto {
  COMPANY = 'COMPANY',
  ZONE = 'ZONE',
  REGION = 'REGION',
  BRANCH = 'BRANCH',
}
export enum LanguageDto {
  EN = 'EN',
  HI = 'HI',
}
export enum EmployeeEditableStatus {
  ACTIVE = 'ACTIVE',
  ON_LEAVE = 'ON_LEAVE',
}
export enum EmployeeListStatus {
  ACTIVE = 'ACTIVE',
  ON_LEAVE = 'ON_LEAVE',
  INACTIVE = 'INACTIVE',
  EXITED = 'EXITED',
}
export enum CoverageRoleDto {
  SERVICE = 'SERVICE',
  RETURN_HUB = 'RETURN_HUB',
}

export class ListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search code or name' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;
}

// ----------------------------------------------------------------- zones / regions / branches
export class CreateZoneDto {
  @ApiProperty({ example: 'EAST' })
  @Upper()
  @Matches(/^[A-Z0-9_-]{2,10}$/)
  code: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  headEmployeeId?: string;
}

export class UpdateZoneDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  headEmployeeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ZoneListQueryDto extends ListQueryDto {}

export class CreateRegionDto {
  @ApiProperty({ example: 'MUM-R' })
  @Upper()
  @Matches(/^[A-Z0-9_-]{2,10}$/)
  code: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @ApiProperty()
  @IsUUID()
  zoneId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  managerEmployeeId?: string;
}

export class UpdateRegionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ description: 'Moving a region moves all its branches to the new zone' })
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  managerEmployeeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RegionListQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  zoneId?: string;
}

export class CreateBranchDto {
  @ApiProperty({ example: 'PUN' })
  @Upper()
  @Matches(/^[A-Z0-9_-]{2,12}$/)
  code: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiProperty({ description: 'The zone is derived from the region' })
  @IsUUID()
  regionId: string;

  @ApiPropertyOptional({ description: 'Must match the region zone when given' })
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiProperty({ type: [String], description: 'At least one Indian mobile or STD landline' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsIndianPhone({ each: true })
  phones: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  managerEmployeeId?: string;
}

export class UpdateBranchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  locationId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsIndianPhone({ each: true })
  phones?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  managerEmployeeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BranchListQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;
}

export class WorkingDayDto {
  @ApiProperty({ minimum: 0, maximum: 6, description: '0 = Sunday ... 6 = Saturday' })
  @IsInt()
  @Min(0)
  @Max(6)
  weekday: number;

  @ApiProperty()
  @IsBoolean()
  isOff: boolean;

  @ApiPropertyOptional({ example: '09:30' })
  @IsOptional()
  @IsHm()
  opensAt?: string;

  @ApiPropertyOptional({ example: '18:30' })
  @IsOptional()
  @IsString()
  @Matches(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/)
  closesAt?: string;
}

export class PutWorkingHoursDto {
  @ApiProperty({ type: [WorkingDayDto], description: 'Exactly 7 rows, one per weekday' })
  @IsArray()
  @ArrayMinSize(7)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WorkingDayDto)
  days: WorkingDayDto[];
}

export class CoverageItemDto {
  @ApiProperty()
  @IsUUID()
  locationId: string;

  @ApiProperty({ enum: CoverageRoleDto })
  @IsEnum(CoverageRoleDto)
  role: CoverageRoleDto;
}

export class PutCoverageDto {
  @ApiProperty({ type: [CoverageItemDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CoverageItemDto)
  items: CoverageItemDto[];
}

export class CalendarQueryDto {
  @ApiPropertyOptional({ description: 'ISO instant; defaults to now' })
  @IsOptional()
  @IsDateString()
  at?: string;

  @ApiPropertyOptional({ enum: ['hours', '24x7'], default: 'hours' })
  @IsOptional()
  @IsIn(['hours', '24x7'])
  mode?: 'hours' | '24x7';
}

export class AddWorkingMinutesQueryDto {
  @ApiProperty({ description: 'ISO instant to start from' })
  @IsDateString()
  from: string;

  @ApiProperty({ minimum: 0, maximum: 100000 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  minutes: number;

  @ApiPropertyOptional({ enum: ['hours', '24x7'], default: 'hours' })
  @IsOptional()
  @IsIn(['hours', '24x7'])
  mode?: 'hours' | '24x7';
}

// ----------------------------------------------------------------- holidays
export class CreateHolidayDto {
  @ApiProperty({ example: '2026-11-12' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiPropertyOptional({
    description: 'Zone holiday; omit both zoneId and branchId for company-wide',
  })
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class HolidayListQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  zoneId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ enum: ['company', 'zone', 'branch'] })
  @IsOptional()
  @IsIn(['company', 'zone', 'branch'])
  scope?: 'company' | 'zone' | 'branch';
}

// ----------------------------------------------------------------- levels / designations
export class UpdateLevelDto {
  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;
}

export class VerticalLevelItemDto {
  @ApiProperty()
  @IsUUID()
  verticalId: string;

  @ApiProperty()
  @IsUUID()
  levelId: string;

  @ApiProperty()
  @IsBoolean()
  isEnabled: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Trim(true)
  @IsString()
  @MaxLength(60)
  displayName?: string | null;
}

export class PutVerticalLevelsDto {
  @ApiProperty({ type: [VerticalLevelItemDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => VerticalLevelItemDto)
  items: VerticalLevelItemDto[];
}

export class VerticalLevelQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  verticalId?: string;
}

export class CreateDesignationDto {
  @ApiProperty()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @ApiProperty()
  @IsUUID()
  levelId: string;

  @ApiProperty()
  @IsUUID()
  verticalId: string;
}

export class UpdateDesignationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ description: 'Remapping with employees attached needs confirm=true' })
  @IsOptional()
  @IsUUID()
  levelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Confirms the remap after seeing the affected employee count',
  })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
}

export class DesignationListQueryDto extends ListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  verticalId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  levelId?: string;
}

// ----------------------------------------------------------------- employees
export class CreateEmployeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Upper()
  @Matches(/^[A-Z0-9_-]{2,20}$/)
  code?: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '9876543210' })
  @Trim()
  @IsIndianMobile()
  mobile: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
  @MaxLength(120)
  email?: string;

  @ApiProperty()
  @IsUUID()
  verticalId: string;

  @ApiProperty()
  @IsUUID()
  designationId: string;

  @ApiProperty({ enum: ScopeTypeDto })
  @IsEnum(ScopeTypeDto)
  scopeType: ScopeTypeDto;

  @ApiPropertyOptional({ description: 'Zone, region or branch id; empty for COMPANY' })
  @IsOptional()
  @IsUUID()
  scopeId?: string;

  @ApiPropertyOptional({ description: 'Defaults to scopeId when scopeType is BRANCH' })
  @IsOptional()
  @IsUUID()
  homeBranchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  managerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  backupId?: string;

  @ApiPropertyOptional({ enum: LanguageDto })
  @IsOptional()
  @IsEnum(LanguageDto)
  language?: LanguageDto;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  joinedOn?: string;

  @ApiPropertyOptional({ description: 'Confirms warnings such as a manager who is not senior' })
  @IsOptional()
  @IsBoolean()
  confirmWarnings?: boolean;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsIndianMobile()
  mobile?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
  @MaxLength(120)
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  designationId?: string;

  @ApiPropertyOptional({ enum: ScopeTypeDto })
  @IsOptional()
  @IsEnum(ScopeTypeDto)
  scopeType?: ScopeTypeDto;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  scopeId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  homeBranchId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  managerId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  backupId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  delegateId?: string | null;

  @ApiPropertyOptional({ enum: LanguageDto })
  @IsOptional()
  @IsEnum(LanguageDto)
  language?: LanguageDto;

  @ApiPropertyOptional({
    enum: EmployeeEditableStatus,
    description: 'Use /deactivate to exit someone',
  })
  @IsOptional()
  @IsEnum(EmployeeEditableStatus)
  status?: EmployeeEditableStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  confirmWarnings?: boolean;
}

export class EmployeeListQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  verticalId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  designationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  managerId?: string;

  @ApiPropertyOptional({ enum: EmployeeListStatus })
  @IsOptional()
  @IsEnum(EmployeeListStatus)
  status?: EmployeeListStatus;
}

export class DeactivateEmployeeDto {
  @ApiPropertyOptional({
    description: 'Receives direct reports (required when there are any) and open work',
  })
  @IsOptional()
  @IsUUID()
  reassignToEmployeeId?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  exitedOn?: string;
}

export class EmployeeBranchItemDto {
  @ApiProperty()
  @IsUUID()
  branchId: string;

  @ApiProperty()
  @IsBoolean()
  isPrimary: boolean;
}

export class PutEmployeeBranchesDto {
  @ApiProperty({ type: [EmployeeBranchItemDto], description: 'Exactly one primary when not empty' })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => EmployeeBranchItemDto)
  branches: EmployeeBranchItemDto[];
}

export class CreateDelegationDto {
  @ApiProperty()
  @IsUUID()
  delegateId: string;

  @ApiProperty({ example: '2026-12-03T00:00:00+05:30' })
  @IsDateString()
  fromAt: string;

  @ApiProperty({ example: '2026-12-06T23:59:59+05:30' })
  @IsDateString()
  toAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class OrgTreeQueryDto {
  @ApiPropertyOptional({ description: 'Include the people of each branch' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  includeEmployees?: boolean;
}

export class ReportingTreeQueryDto {
  @ApiPropertyOptional({ description: 'Root employee; defaults to everyone without a manager' })
  @IsOptional()
  @IsUUID()
  rootId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 9, default: 9 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  depth?: number;
}
