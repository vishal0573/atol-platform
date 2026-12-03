import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuoteDraftStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

export class DraftListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: QuoteDraftStatus, default: 'DRAFT' })
  @IsOptional()
  @IsEnum(QuoteDraftStatus)
  status?: QuoteDraftStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional({ description: 'Only drafts flagged against the benchmark' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  flagged?: boolean;
}

export class ConfirmDraftDto {
  @ApiProperty() @IsUUID() draftId!: string;
  @ApiPropertyOptional({
    description: 'Pick the requirement when the reply could belong to several',
  })
  @IsOptional()
  @IsUUID()
  placementId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
  @ApiPropertyOptional({ description: 'Corrected rate in paise (default: the read rate)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000_000)
  ratePaise?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(500) qtyAvailable?: number;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) remarks?: string;
  @ApiPropertyOptional({
    description: 'Required to confirm a rate 50 percent or more away from the benchmark',
  })
  @IsOptional()
  @IsBoolean()
  confirmOutlier?: boolean;
}
