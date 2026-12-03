import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VendorType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class StaffAudienceDto {
  @ApiPropertyOptional({ description: 'Everyone in the allowed branches' })
  @IsOptional()
  @IsBoolean()
  all?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Role codes, e.g. OPS_EXEC' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  roles?: string[];
}

export class VendorAudienceDto {
  @ApiPropertyOptional({ description: 'All active partners in the allowed branches' })
  @IsOptional()
  @IsBoolean()
  all?: boolean;

  @ApiPropertyOptional({ enum: VendorType, isArray: true, description: 'Owners, brokers or both' })
  @IsOptional()
  @IsArray()
  @IsEnum(VendorType, { each: true })
  types?: VendorType[];
}

export class AudienceDto {
  @ApiPropertyOptional({ type: StaffAudienceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => StaffAudienceDto)
  staff?: StaffAudienceDto;

  @ApiPropertyOptional({ type: VendorAudienceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => VendorAudienceDto)
  vendors?: VendorAudienceDto;

  @ApiPropertyOptional({
    type: [String],
    description: 'Limit to these branches (a Branch Manager is always limited to their own)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  branchIds?: string[];
}

export class CreateAnnouncementDto {
  @ApiProperty() @Trim() @IsString() @MaxLength(150) title!: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(150) titleHi?: string;
  @ApiProperty() @Trim() @IsString() @MaxLength(4000) body!: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(4000) bodyHi?: string;

  @ApiProperty({ type: AudienceDto })
  @ValidateNested()
  @Type(() => AudienceDto)
  audience!: AudienceDto;

  @ApiPropertyOptional({ description: 'Future time = scheduled; default now' })
  @IsOptional()
  @IsDateString()
  publishAt?: string;

  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireRead?: boolean;

  @ApiPropertyOptional({ description: 'Also send by WhatsApp (partners with consent)' })
  @IsOptional()
  @IsBoolean()
  sendWhatsapp?: boolean;

  @ApiPropertyOptional({
    description: 'Send without a Hindi version (otherwise 409 CONFIRMATION_REQUIRED)',
  })
  @IsOptional()
  @IsBoolean()
  confirmNoHindi?: boolean;
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(150) title?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(150) titleHi?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(4000) body?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(4000) bodyHi?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() publishAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireRead?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmNoHindi?: boolean;
}

export class AnnouncementFeedQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Only unread' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  unread?: boolean;
}

export class ReadsQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;

  @ApiPropertyOptional({ description: 'Only people who have not read it' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  unreadOnly?: boolean;
}
