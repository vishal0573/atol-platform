import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Trim } from '../../../common/validation/decorators';

export class SuggestQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() placementId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
}

export class AskDto {
  @ApiProperty({ example: 'lowest rate Mumbai-Delhi 32 ft in the last 3 months?' })
  @Trim()
  @IsString()
  @MinLength(4)
  @MaxLength(500)
  question!: string;
  @ApiPropertyOptional({ enum: ['en', 'hi'] }) @IsOptional() @IsIn(['en', 'hi']) language?: string;
}

export class DetectPromisesDto {
  @ApiProperty({ description: 'A message the caller sent (never a received one)' })
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  text!: string;
  @ApiProperty({ enum: ['email', 'whatsapp'] }) @IsIn(['email', 'whatsapp']) channel!:
    'email' | 'whatsapp';
  @ApiPropertyOptional() @IsOptional() @IsDateString() sentAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
}

export class ConfirmPromiseDto {
  @ApiProperty() @Trim() @IsString() @MaxLength(140) what!: string;
  @ApiProperty() @IsDateString() dueAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) promiseType?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() enquiryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confirmPast?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() requestId?: string;
}

export class OutlookQueryDto {
  @ApiProperty() @IsUUID() routeId!: string;
  @ApiProperty() @IsUUID() vehicleTypeId!: string;
}
