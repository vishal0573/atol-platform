import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CursorQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

export enum AuditActionDto {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DEACTIVATE = 'DEACTIVATE',
  READ_CONFIDENTIAL = 'READ_CONFIDENTIAL',
  EXPORT = 'EXPORT',
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  LOGIN_FAILED = 'LOGIN_FAILED',
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export class AuditQueryDto extends CursorQueryDto {
  /** Entity (model) name, e.g. Vendor, Enquiry, Setting. */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(40)
  entity?: string;

  @IsOptional()
  @IsUUID()
  entityId?: string;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsEnum(AuditActionDto)
  action?: AuditActionDto;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  /** ISO date-time; the range is limited to 12 months (defaults to the 12 months before `to`). */
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  withTotal?: boolean;
}
