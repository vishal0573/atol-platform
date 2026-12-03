import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Language } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';
import { Trim } from '../../../common/validation/decorators';

export class VideoQueryDto {
  @ApiPropertyOptional({ example: 'V-P-02' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  screenKey?: string;
}

export class CreateHelpVideoDto {
  @ApiProperty({ example: 'V-P-02' }) @Trim() @IsString() @MaxLength(60) screenKey!: string;
  @ApiProperty({ enum: Language }) @IsEnum(Language) language!: Language;
  @ApiProperty() @Trim() @IsString() @MaxLength(120) title!: string;
  @ApiPropertyOptional({ description: 'Hosted video link (https)' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(300)
  url?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateHelpVideoDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(120) title?: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(300)
  url?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class TourQueryDto {
  @ApiProperty({ enum: ['partner', 'team', 'management', 'web'] })
  @IsIn(['partner', 'team', 'management', 'web'])
  app!: string;
  @ApiPropertyOptional({
    enum: ['en', 'hi'],
    description:
      'Step text language; defaults to the user profile language (web sends its UI language)',
  })
  @IsOptional()
  @IsIn(['en', 'hi'])
  lang?: 'en' | 'hi';
  @ApiPropertyOptional({
    description: 'Return the tour even when already seen (re-open from Help)',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  force?: boolean;
}

export class FinishTourDto {
  @ApiProperty({ enum: ['DONE', 'SKIPPED'] }) @IsIn(['DONE', 'SKIPPED']) status!:
    'DONE' | 'SKIPPED';
}
