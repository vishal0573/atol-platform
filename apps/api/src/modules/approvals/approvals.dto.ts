import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQueryDto } from '../../common/dto/pagination.dto';

export const APPROVAL_TYPES = ['VENDOR_ONBOARD', 'BLACKLIST', 'BLACKLIST_LIFT'] as const;

export class ApprovalListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: APPROVAL_TYPES })
  @IsOptional()
  @IsIn(APPROVAL_TYPES)
  type?: (typeof APPROVAL_TYPES)[number];
}
