import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class SettingTargetQueryDto {
  @ApiPropertyOptional({ enum: ['GLOBAL', 'BRANCH'], default: 'GLOBAL' })
  @IsOptional()
  @IsIn(['GLOBAL', 'BRANCH'])
  scope: 'GLOBAL' | 'BRANCH' = 'GLOBAL';

  @ApiPropertyOptional({ description: 'Branch id when scope=BRANCH' })
  @IsOptional()
  @IsUUID()
  scopeId?: string;
}

export class UpdateSettingDto extends SettingTargetQueryDto {
  @ApiProperty({ description: 'New value; shape depends on the key (see GET /settings)' })
  @Allow() // any JSON (null is a valid value for some keys); validated by the key's schema
  value: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
