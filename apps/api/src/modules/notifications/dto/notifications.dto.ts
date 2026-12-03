import { ApiPropertyOptional } from '@nestjs/swagger';
import { Channel } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CursorQueryDto } from '../../../common/dto/pagination.dto';

export class NotificationListQueryDto extends CursorQueryDto {
  @ApiPropertyOptional({ description: 'Only unread items' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unread?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  type?: string;

  @ApiPropertyOptional({ description: 'Search title / body keys and parameters' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class PreferenceItemDto {
  @IsString()
  @MaxLength(40)
  eventType!: string;

  @IsEnum(Channel)
  channel!: Channel;

  @IsBoolean()
  muted!: boolean;
}

export class SetPreferencesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PreferenceItemDto)
  items!: PreferenceItemDto[];
}
