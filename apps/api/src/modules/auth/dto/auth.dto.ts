import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Matches,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export enum PlatformDto {
  ANDROID = 'ANDROID',
  IOS = 'IOS',
  WINDOWS = 'WINDOWS',
  WEB = 'WEB',
}

export class LoginDto {
  @ApiProperty({ description: 'Mobile number or email', example: 'admin@atol.local' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  identifier: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;

  @ApiProperty({
    description: 'Random UUID generated at first install',
    example: 'b9d7f9a0-5c1f-4d5c-9b6e-2f0c6d5a1e11',
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  deviceId: string;

  @ApiProperty({ enum: PlatformDto })
  @IsEnum(PlatformDto)
  platform: PlatformDto;

  @ApiPropertyOptional({ example: 'team' })
  @IsOptional()
  @IsIn(['web', 'desktop', 'partner', 'team', 'management'])
  appFlavor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  fcmToken?: string;
}

export class RefreshDto {
  /** Optional: the web portal sends it as the `atol_rt` cookie instead (body wins when both are present). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  deviceId: string;
}

export class LogoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  refreshToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allDevices?: boolean;
}

export class OtpRequestDto {
  @ApiProperty({ example: '9876543210' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  mobile: string;

  @ApiProperty({ enum: ['LOGIN'] })
  @IsIn(['LOGIN'])
  purpose: 'LOGIN';

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  deviceId: string;
}

export class OtpVerifyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9a-f-]{36}$/i)
  challengeId: string;

  @ApiProperty({ example: '123456' })
  @Transform(trim)
  @IsString()
  @Length(6, 6)
  @Matches(/^[0-9]{6}$/)
  code: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  deviceId: string;

  @ApiProperty({ enum: PlatformDto })
  @IsEnum(PlatformDto)
  platform: PlatformDto;

  @ApiPropertyOptional({ example: 'partner' })
  @IsOptional()
  @IsIn(['partner', 'team', 'management'])
  appFlavor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  fcmToken?: string;
}

export class UpdateMeDto {
  @ApiProperty({ enum: ['en', 'hi'] })
  @IsIn(['en', 'hi'])
  language: 'en' | 'hi';
}

export class PasswordForgotDto {
  @ApiProperty({ description: 'Staff mobile number or email', example: 'exec@atol.local' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  identifier: string;
}

/** Policy: 10-128 characters with a lower-case letter, an upper-case letter and a digit (doc M12 US-M12-07). */
export class PasswordResetDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  identifier: string;

  @ApiProperty({ example: '123456' })
  @Transform(trim)
  @IsString()
  @Length(6, 6)
  @Matches(/^[0-9]{6}$/)
  code: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).+$/)
  newPassword: string;
}

/** Signed-in password change; also how a temporary password from an administrator is replaced. */
export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).+$/)
  newPassword: string;
}
