import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Save one integration (D-114). A null or empty value removes the saved value: the server value applies again. */
export class SaveIntegrationDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string', nullable: true },
    example: { WHATSAPP_ACCESS_TOKEN: 'EAAG…', WHATSAPP_ENABLED: 'true' },
  })
  @IsObject()
  values!: Record<string, string | null>;

  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) currentPassword!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/** Show the full secret values of one integration (or one field) after re-entering the caller password. */
export class RevealIntegrationDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) currentPassword!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) field?: string;
}

export class TestIntegrationDto {
  @ApiPropertyOptional({ description: 'SMS test: mobile number to send one test message to' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  mobile?: string;

  @ApiPropertyOptional({ description: 'System email test: address to send one test email to' })
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  email?: string;
}
