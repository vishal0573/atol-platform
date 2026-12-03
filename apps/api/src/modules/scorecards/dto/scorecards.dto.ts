import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';

export enum SubjectTypeDto {
  EMPLOYEE = 'EMPLOYEE',
  BRANCH = 'BRANCH',
  VENDOR = 'VENDOR',
}

export enum SnapshotPeriodDto {
  DAY = 'DAY',
  WEEK = 'WEEK',
  MONTH = 'MONTH',
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Period of a scorecard: a stored period (day, week from Monday, month) or a custom IST range computed on demand. */
export class ScorePeriodDto {
  @ApiPropertyOptional({ enum: SnapshotPeriodDto, default: 'MONTH' })
  @IsOptional()
  @IsEnum(SnapshotPeriodDto)
  periodType?: SnapshotPeriodDto;

  @ApiPropertyOptional({
    description: 'First IST day of the period; default the current one',
    example: '2026-12-01',
  })
  @IsOptional()
  @Matches(DAY)
  periodStart?: string;

  @ApiPropertyOptional({
    description: 'Custom range start (IST day); with `to` it replaces the stored period',
  })
  @IsOptional()
  @Matches(DAY)
  from?: string;

  @ApiPropertyOptional({ description: 'Custom range end (IST day, included)' })
  @IsOptional()
  @Matches(DAY)
  to?: string;
}

export class ScorecardListQueryDto extends PageQueryDto {
  @ApiProperty({ enum: SubjectTypeDto }) @IsEnum(SubjectTypeDto) subjectType: SubjectTypeDto;
  @ApiPropertyOptional({ enum: SnapshotPeriodDto, default: 'MONTH' })
  @IsOptional()
  @IsEnum(SnapshotPeriodDto)
  periodType?: SnapshotPeriodDto;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) periodStart?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) to?: string;
  @ApiPropertyOptional({ description: 'Employees of this branch (home branch)' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
  @ApiPropertyOptional({ description: 'Name search' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
}

export class ScorecardDetailQueryDto extends ScorePeriodDto {
  @ApiPropertyOptional({ description: 'Periods of trend history (default 12)', maximum: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  history?: number;
}

export enum LeagueLevelDto {
  branch = 'branch',
  region = 'region',
  zone = 'zone',
  employee = 'employee',
}

export class LeagueQueryDto extends ScorePeriodDto {
  @ApiPropertyOptional({ enum: LeagueLevelDto, default: 'branch' })
  @IsOptional()
  @IsEnum(LeagueLevelDto)
  level?: LeagueLevelDto;
}

export class InactiveBrokersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: 'Days without a quote; default the setting (180)',
    minimum: 30,
    maximum: 1095,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(1095)
  days?: number;
  @ApiPropertyOptional({ description: 'Name or code search' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
}

export class SetScoreWeightsDto {
  @ApiProperty({ enum: ['employee', 'branch', 'vendor'] })
  @IsEnum(['employee', 'branch', 'vendor'])
  subject: 'employee' | 'branch' | 'vendor';

  @ApiProperty({
    description: 'Percent per measure; every measure must be present and the total 100',
  })
  @IsObject()
  weights: Record<string, number>;
}

export class LeaderboardQueryDto {
  @ApiPropertyOptional({
    description: 'Month, YYYY-MM; default the last finished month',
    example: '2026-11',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/)
  month?: string;
}
