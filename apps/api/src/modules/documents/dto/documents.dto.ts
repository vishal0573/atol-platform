import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

/** Code of the DOC_TYPE option list (admin-managed); the service checks it is active. */
export const DOC_TYPE_PATTERN = /^[A-Z0-9_]{2,40}$/;
export type DocType = string;

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

/** Multipart text fields of an upload. */
export class UploadDocumentDto {
  @ApiProperty({ maxLength: 150 }) @Trim() @IsString() @MaxLength(150) title!: string;
  @ApiProperty({ example: 'RC' }) @Matches(DOC_TYPE_PATTERN) docType!: DocType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional({ example: '2027-03-31' }) @IsOptional() @IsDateString() expiresOn?: string;
}

export class UpdateDocumentDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(150) title?: string;
  @ApiPropertyOptional({ example: 'RC' })
  @IsOptional()
  @Matches(DOC_TYPE_PATTERN)
  docType?: DocType;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsDateString() expiresOn?: string | null;
}

export class DocumentListQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional({ example: 'RC' })
  @IsOptional()
  @Matches(DOC_TYPE_PATTERN)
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
