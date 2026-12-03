import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BlacklistEntityType, BlacklistKind, BlacklistStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PageQueryDto } from '../../../common/dto/pagination.dto';
import { Trim } from '../../../common/validation/decorators';

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class BlacklistListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: BlacklistEntityType })
  @IsOptional()
  @IsEnum(BlacklistEntityType)
  entityType?: BlacklistEntityType;
  @ApiPropertyOptional({ enum: BlacklistKind })
  @IsOptional()
  @IsEnum(BlacklistKind)
  kind?: BlacklistKind;
  @ApiPropertyOptional({ enum: BlacklistStatus })
  @IsOptional()
  @IsEnum(BlacklistStatus)
  status?: BlacklistStatus;
  @ApiPropertyOptional() @IsOptional() @IsUUID() entityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() reasonId?: string;
  @ApiPropertyOptional({ description: 'Only entries that block right now' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  active?: boolean;
  @ApiPropertyOptional({ description: 'Only entries waiting for my decision' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  pendingMine?: boolean;
}

export class BlacklistCheckQueryDto {
  @ApiProperty({ enum: BlacklistEntityType })
  @IsEnum(BlacklistEntityType)
  entityType!: BlacklistEntityType;
  @ApiProperty() @IsUUID() entityId!: string;
}

export class CreateBlacklistDto {
  @ApiProperty({ enum: BlacklistEntityType })
  @IsEnum(BlacklistEntityType)
  entityType!: BlacklistEntityType;
  @ApiProperty() @IsUUID() entityId!: string;
  @ApiPropertyOptional({ enum: BlacklistKind, default: 'BLACKLIST' })
  @IsOptional()
  @IsEnum(BlacklistKind)
  kind?: BlacklistKind;
  @ApiProperty({ description: 'ReasonCode of type BLACKLIST' }) @IsUUID() reasonCodeId!: string;
  @ApiProperty() @Trim() @IsString() @IsNotEmpty() @MaxLength(2000) remarks!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() evidenceFileId?: string;
  @ApiPropertyOptional({ description: 'Default: when approved' })
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;
  @ApiPropertyOptional({ description: 'End date (required for SUSPENSION, max 180 days)' })
  @IsOptional()
  @IsDateString()
  until?: string;
  @ApiPropertyOptional({ description: 'Review reminder date' })
  @IsOptional()
  @IsDateString()
  reviewOn?: string;
}

export class ApproveBlacklistDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() reviewOn?: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(500) note?: string;
}

export class DecisionNoteDto {
  @ApiProperty({ description: 'Mandatory reason for the decision' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}

export class ReinstatementRequestDto {
  @ApiProperty() @Trim() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
