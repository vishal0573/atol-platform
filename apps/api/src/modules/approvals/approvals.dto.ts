import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/validation/decorators';
import { PageQueryDto } from '../../common/dto/pagination.dto';

export const APPROVAL_TYPES = [
  'VENDOR_ONBOARD',
  'BLACKLIST',
  'BLACKLIST_LIFT',
  'DEADLINE_EXTENSION',
  'COSTLIER_SELECTION',
  'CHANGE_REQUEST',
] as const;

export class ApprovalListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: APPROVAL_TYPES })
  @IsOptional()
  @IsIn(APPROVAL_TYPES)
  type?: (typeof APPROVAL_TYPES)[number];
}

/** Reason for releasing a stuck claim (mandatory, audited). */
export class ReleaseClaimDto {
  @ApiProperty({ description: 'Why the claim is released (audited)' })
  @Trim()
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

/** Decision note: optional on approve; mandatory on reject for a costlier selection (checked in the service). */
export class ApprovalDecisionDto {
  @ApiPropertyOptional({
    description: 'Reason for the decision (reject: mandatory for a costlier selection)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  note?: string;
}
