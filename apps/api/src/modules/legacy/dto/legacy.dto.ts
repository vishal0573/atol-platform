import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SyncStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

const bool = ({ value }: { value: unknown }) =>
  value === true || value === 'true' ? true : value === false || value === 'false' ? false : value;

export class ValidateTokenDto {
  @ApiProperty({
    description: 'The placement token as typed or scanned (any case, with or without dashes)',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  token!: string;

  @ApiPropertyOptional({
    description: 'Entry id in the legacy system; stored as legacyRef when the token is used',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  entryRef?: string;

  @ApiPropertyOptional({ default: true, description: 'false = check only, the token stays usable' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  consume?: boolean;
}

export class ConsumeTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  token!: string;

  @ApiProperty({ description: 'Entry id in the legacy system' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  legacyRef!: string;
}

export class SyncBatchDto {
  @ApiProperty({
    type: [Object],
    description: 'Up to 1000 records of the entity (ADR-009 section 3)',
  })
  @IsArray()
  @ArrayMaxSize(1000)
  @IsObject({ each: true })
  items!: Record<string, unknown>[];
}

export class SyncPullQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  cursor?: string;
}

export class SyncLogQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: SyncStatus })
  @IsOptional()
  @IsEnum(SyncStatus)
  status?: SyncStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  entity?: string;
}

export class AccessLogQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['OK', 'REJECTED'] })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  outcome?: string;
}

export class OutstandingQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Client name or code' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Only clients whose figure is stale or missing' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  stale?: boolean;
}

export class RunSyncDto {
  @ApiProperty({ example: 'outstanding' })
  @IsString()
  @MaxLength(40)
  entity!: string;
}

export class FileDropQueryDto {
  @ApiProperty({ example: 'outstanding' })
  @IsString()
  @MaxLength(40)
  entity!: string;
}
