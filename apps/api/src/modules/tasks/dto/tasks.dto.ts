import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class TaskListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Only tasks where I am the assignee or backup' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  mine?: boolean;

  @ApiPropertyOptional({ description: 'Tasks of the people reporting to me (my team)' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  team?: boolean;

  @ApiPropertyOptional({ description: 'Comma list of TaskStatus' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  status?: string;

  @ApiPropertyOptional({ description: 'Comma list of TaskType' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  type?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() assigneeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() placementId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;

  @ApiPropertyOptional({ description: 'Only overdue (flag set, or due time passed while running)' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  overdue?: boolean;

  @ApiPropertyOptional({
    description: 'Only tasks flagged for reassignment (assignee left or deactivated)',
  })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  flagged?: boolean;

  @ApiPropertyOptional({ description: 'Escalation level at least this' })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? value : Number(value)))
  @IsInt()
  @Min(0)
  @Max(6)
  minLevel?: number;
}

export class PauseTaskDto {
  @ApiProperty({ description: 'ReasonCode of type PAUSE' })
  @IsUUID()
  reasonCodeId!: string;

  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
}

export class CompleteTaskDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
}

export class ReassignTaskDto {
  @ApiProperty() @IsUUID() assigneeId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() backupId?: string;
  @ApiPropertyOptional({
    description:
      'Another branch (head-office takeover): a new task is created there and this one is CANCELLED',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;
  @ApiProperty() @Trim() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class EscalateTaskDto {
  @ApiProperty({ description: 'Why help is needed (mandatory)' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({
    description: 'Escalate to this level (1 BM, 2 RM, 3 Zonal Head, 4 GM/VP); default next',
  })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? value : Number(value)))
  @IsInt()
  @Min(1)
  @Max(4)
  level?: number;
}

export class EscalationListQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() targetEmployeeId?: string;

  @ApiPropertyOptional({ description: 'Level of the escalation (0 reminder .. 4 critical)' })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? value : Number(value)))
  @IsInt()
  @Min(0)
  @Max(6)
  level?: number;

  @ApiPropertyOptional({ description: 'Fired on or after (ISO date)' })
  @IsOptional()
  @IsDateString()
  from?: string;
  @ApiPropertyOptional({ description: 'Fired before (ISO date)' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ description: 'Escalations to me (I am the target)' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  toMe?: boolean;
}

export class EscalationBoardQueryDto {
  @ApiPropertyOptional({ enum: ['branch', 'zone'], default: 'branch' })
  @IsOptional()
  @IsString()
  groupBy?: 'branch' | 'zone';
}

/** SLA breach report filters (US-M07-11): branch, level and period. */
export class SlaReportQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;

  @ApiPropertyOptional({ description: 'Escalation level 1..4' })
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? value : Number(value)))
  @IsInt()
  @Min(1)
  @Max(4)
  level?: number;

  @ApiPropertyOptional({
    description: 'Breach fired on or after (ISO date); default 30 days before `to`',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Breach fired before (ISO date); default now' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
