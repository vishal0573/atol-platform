import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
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

export const DOC_TYPES = [
  'RC',
  'INSURANCE',
  'PUC',
  'FITNESS',
  'PERMIT',
  'DL',
  'PAN',
  'GST',
  'AGREEMENT',
  'KYC',
  'OTHER',
] as const;
export type DocType = (typeof DOC_TYPES)[number];

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

/** Multipart text fields of an upload. */
export class UploadDocumentDto {
  @ApiProperty({ maxLength: 150 }) @Trim() @IsString() @MaxLength(150) title!: string;
  @ApiProperty({ enum: DOC_TYPES }) @IsIn(DOC_TYPES as unknown as string[]) docType!: DocType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional({ example: '2027-03-31' }) @IsOptional() @IsDateString() expiresOn?: string;
}

export class UpdateDocumentDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(150) title?: string;
  @ApiPropertyOptional({ enum: DOC_TYPES })
  @IsOptional()
  @IsIn(DOC_TYPES as unknown as string[])
  docType?: DocType;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsDateString() expiresOn?: string | null;
}

export class DocumentListQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional({ enum: DOC_TYPES })
  @IsOptional()
  @IsIn(DOC_TYPES as unknown as string[])
  docType?: DocType;
  @ApiPropertyOptional({ description: 'Expiring within this many days (or already expired)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  expiringInDays?: number;
  @ApiPropertyOptional() @IsOptional() @Transform(bool) @IsBoolean() includeArchived?: boolean;
}
