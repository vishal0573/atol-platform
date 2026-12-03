import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { REPORT_WINDOWS } from '../domain/cadence';
import { REPORT_KIND_KEYS } from '../report-kinds';

export class CreateReportScheduleDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @ApiProperty({ enum: REPORT_KIND_KEYS }) @IsIn(REPORT_KIND_KEYS) report!: string;
  @ApiProperty({ enum: ['DAILY', 'WEEKLY', 'MONTHLY'] })
  @IsIn(['DAILY', 'WEEKLY', 'MONTHLY'])
  frequency!: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  @ApiProperty({ example: '07:30', description: 'IST time of day, HH:mm' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  time!: string;
  @ApiPropertyOptional({ description: 'WEEKLY: 1 Monday to 7 Sunday', minimum: 1, maximum: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  weekday?: number;
  @ApiPropertyOptional({ description: 'MONTHLY: day of month 1 to 28', minimum: 1, maximum: 28 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(28)
  dayOfMonth?: number;
  @ApiProperty({
    enum: REPORT_WINDOWS,
    description: 'Period the report covers, counted back from the run day',
  })
  @IsIn(REPORT_WINDOWS as unknown as string[])
  window!: string;
  @ApiProperty({
    type: [String],
    description: 'Role codes; every active staff user holding one receives the report',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  roles!: string[];
  @ApiPropertyOptional({
    description: "Optional extra filters, applied inside each recipient's own scope",
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
}

export class UpdateReportScheduleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @ApiPropertyOptional({ enum: ['DAILY', 'WEEKLY', 'MONTHLY'] })
  @IsOptional()
  @IsIn(['DAILY', 'WEEKLY', 'MONTHLY'])
  frequency?: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  @ApiPropertyOptional() @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) time?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  weekday?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(28)
  dayOfMonth?: number;
  @ApiPropertyOptional({ enum: REPORT_WINDOWS })
  @IsOptional()
  @IsIn(REPORT_WINDOWS as unknown as string[])
  window?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  roles?: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ReportRunsQueryDto extends PageQueryDto {}
