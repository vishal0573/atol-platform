import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { OPTION_LIST_KEYS } from '@atol/shared';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim, Upper } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

const LIST_KEY = /^[A-Z][A-Z0-9_]{1,39}$/;

export class ListOptionListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: OPTION_LIST_KEYS })
  @IsOptional()
  @IsString()
  @Matches(LIST_KEY)
  listKey?: string;

  @ApiPropertyOptional({ description: 'Search code or label (English or Hindi)' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  isActive?: boolean;
}

export class CreateListOptionDto {
  @ApiProperty({ enum: OPTION_LIST_KEYS })
  @IsString()
  @Matches(LIST_KEY)
  listKey: string;

  @ApiProperty({ example: 'IN_PERSON' })
  @Upper()
  @Matches(/^[A-Z0-9_]{2,40}$/)
  code: string;

  @ApiProperty()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label: string;

  @ApiProperty({ description: 'Hindi label (required: options are shown in both languages)' })
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  labelHi: string;

  @ApiPropertyOptional({ description: 'Defaults to the end of the list' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  sortOrder?: number;
}

export class UpdateListOptionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim(true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  labelHi?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  sortOrder?: number;

  @ApiPropertyOptional({ description: 'Open lists only' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReorderListOptionsDto {
  @ApiProperty({ enum: OPTION_LIST_KEYS })
  @IsString()
  @Matches(LIST_KEY)
  listKey: string;

  @ApiProperty({ description: 'Option ids of the list in the new order' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids: string[];
}

export class LookupOptionQueryDto {
  @ApiProperty({ enum: OPTION_LIST_KEYS })
  @IsString()
  @Matches(LIST_KEY)
  listKey: string;
}
