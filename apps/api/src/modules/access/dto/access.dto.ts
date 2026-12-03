import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DATA_SCOPES, DataScope } from '@atol/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBool = ({ value }: { value: unknown }) =>
  value === 'true' || value === true ? true : value === 'false' || value === false ? false : value;

export class RoleListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search code or name' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ description: 'Include deactivated roles' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  includeInactive?: boolean;
}

export class UserListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search name, email or mobile' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class CreateRoleDto {
  @ApiProperty({ example: 'ZONAL_AUDITOR' })
  @Transform(trim)
  @Matches(/^[A-Z][A-Z0-9_]{1,39}$/)
  code: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  description?: string;

  @ApiProperty({ enum: DATA_SCOPES })
  @IsIn(DATA_SCOPES as readonly string[])
  dataScope: DataScope;

  @ApiPropertyOptional({ type: [String], description: 'Permission codes' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsString({ each: true })
  permissions?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Field group codes' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  fieldGroups?: string[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  description?: string;

  @ApiPropertyOptional({ enum: DATA_SCOPES })
  @IsOptional()
  @IsIn(DATA_SCOPES as readonly string[])
  dataScope?: DataScope;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SetRolePermissionsDto {
  @ApiProperty({ type: [String], description: 'Full replacement set of permission codes' })
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsString({ each: true })
  codes: string[];
}

export class SetRoleFieldGroupsDto {
  @ApiProperty({ type: [String], description: 'Full replacement set of field group codes' })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsString({ each: true })
  codes: string[];
}

export class UserRoleAssignmentDto {
  @ApiProperty()
  @IsUUID()
  roleId: string;

  @ApiPropertyOptional({ enum: ['COMPANY', 'ZONE', 'REGION', 'BRANCH'] })
  @IsOptional()
  @IsIn(['COMPANY', 'ZONE', 'REGION', 'BRANCH'])
  scopeType?: 'COMPANY' | 'ZONE' | 'REGION' | 'BRANCH';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  scopeId?: string;
}

export class SetUserRolesDto {
  @ApiProperty({ type: [UserRoleAssignmentDto], description: 'Full replacement set of roles' })
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => UserRoleAssignmentDto)
  roles: UserRoleAssignmentDto[];
}
