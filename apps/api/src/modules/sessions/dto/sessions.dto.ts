import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegisterDeviceDto {
  @ApiPropertyOptional({ description: 'FCM/APNs registration token' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  fcmToken?: string;

  @ApiPropertyOptional({ example: '1.4.2' })
  @IsOptional()
  @Matches(/^\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/, { message: 'appVersion must be semver' })
  @MaxLength(20)
  appVersion?: string;

  @ApiPropertyOptional({ example: 'Ramesh phone' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  name?: string;
}

export class SetUserActiveDto {
  @ApiPropertyOptional({ description: 'Mandatory (5+ characters) when deactivating' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reason?: string;
}
