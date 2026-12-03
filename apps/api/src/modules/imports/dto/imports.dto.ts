import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

export class UploadImportDto {
  @ApiPropertyOptional({ description: 'Admin override of the load order; the reason is audited' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  skipPrerequisiteReason?: string;
}

export class ApproveImportDto {
  @ApiPropertyOptional({
    enum: ['skip', 'update'],
    default: 'skip',
    description: 'What to do with rows that match an existing record',
  })
  @IsOptional()
  @IsIn(['skip', 'update'])
  onDuplicate?: 'skip' | 'update';
}

const STATUSES = ['UPLOADED', 'VALIDATED', 'APPROVED', 'COMMITTED', 'FAILED', 'REJECTED'] as const;

export class ImportListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Importer slug, e.g. locations' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  type?: string;

  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];
}
