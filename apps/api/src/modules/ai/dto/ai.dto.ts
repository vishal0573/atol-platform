import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { Trim } from '../../../common/validation/decorators';

export class TranslateDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(10_000) text: string;
  @ApiPropertyOptional({ enum: ['auto', 'en', 'hi'] })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  from?: string;
  @ApiProperty({ enum: ['en', 'hi'] }) @IsString() @MaxLength(10) to: string;
}

export class ParseEnquiryDto {
  @ApiProperty({ description: 'Pasted customer message (over 10,000 characters is truncated)' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(50_000)
  text: string;
}

export enum OutcomeDto {
  ACCEPTED = 'ACCEPTED',
  EDITED = 'EDITED',
  REJECTED = 'REJECTED',
}
export class OutcomeBodyDto {
  @ApiProperty({ enum: OutcomeDto }) @IsEnum(OutcomeDto) outcome: OutcomeDto;
}

export class BriefingQueryDto {
  @ApiPropertyOptional({ description: 'Rebuild even when today already has one' })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  force?: boolean;
}

export class AiSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiPropertyOptional({ enum: ['gemini', 'openai', 'grok'] })
  @IsOptional()
  @IsIn(['gemini', 'openai', 'grok'])
  provider?: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsIn(['gemini', 'openai', 'grok', null])
  fallbackProvider?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsObject() models?: Record<string, string>;
  @ApiPropertyOptional() @IsOptional() @IsObject() features?: Record<string, boolean>;
  @ApiPropertyOptional({ description: 'Monthly cap in paise' })
  @IsOptional()
  @IsInt()
  @Min(1)
  monthlyBudgetPaise?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() alertPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() dailyQuotaPerFeature?: number;
  @ApiPropertyOptional() @IsOptional() @IsObject() sources?: Record<string, boolean>;
  @ApiPropertyOptional() @IsOptional() @IsObject() briefing?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @IsObject() prices?: Record<string, unknown>;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) reason?: string;
}
