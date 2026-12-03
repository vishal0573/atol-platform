import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FollowUpKind, FollowUpStatus } from '@prisma/client';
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
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class CreateFollowUpDto {
  @ApiProperty({ enum: FollowUpKind }) @IsEnum(FollowUpKind) kind!: FollowUpKind;
  @ApiProperty({ description: 'Due date and time (ISO 8601)' }) @IsDateString() dueAt!: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
  @ApiPropertyOptional({ description: 'Another employee in my scope; default is me' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
  @ApiPropertyOptional({ description: 'Required to save a due time in the past' })
  @IsOptional()
  @IsBoolean()
  confirmPast?: boolean;
}

export class UpdateFollowUpDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() dueAt?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmPast?: boolean;
}

export class FollowUpListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: FollowUpStatus })
  @IsOptional()
  @IsEnum(FollowUpStatus)
  status?: FollowUpStatus;
  @ApiPropertyOptional({ enum: FollowUpKind })
  @IsOptional()
  @IsEnum(FollowUpKind)
  kind?: FollowUpKind;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ description: 'Only my own follow-ups' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  mine?: boolean;
}

export class DoneFollowUpDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
}
