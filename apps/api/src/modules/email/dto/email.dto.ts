import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from '../../../common/validation/decorators';

export enum EmailThreadStatusDto {
  NEW = 'NEW',
  IN_PROGRESS = 'IN_PROGRESS',
  REPLIED = 'REPLIED',
  CLOSED = 'CLOSED',
}

export enum EmailCategoryDto {
  ENQUIRY = 'ENQUIRY',
  RATE_REQUEST = 'RATE_REQUEST',
  VENDOR_RATE = 'VENDOR_RATE',
  CLIENT_FOLLOWUP = 'CLIENT_FOLLOWUP',
  COMPLAINT = 'COMPLAINT',
  PAYMENT = 'PAYMENT',
  OTHER = 'OTHER',
}

const toBool = () =>
  Transform(({ value }) =>
    value === 'true' || value === true
      ? true
      : value === 'false' || value === false
        ? false
        : value,
  );

export class ThreadListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() cursor?: string;
  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
  @ApiPropertyOptional() @IsOptional() @IsUUID() accountId?: string;
  @ApiPropertyOptional({ enum: EmailThreadStatusDto })
  @IsOptional()
  @IsEnum(EmailThreadStatusDto)
  status?: EmailThreadStatusDto;
  @ApiPropertyOptional({ description: '"me", "none" (unassigned) or an employee id' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  assignedTo?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() clientId?: string;
  @ApiPropertyOptional() @IsOptional() @toBool() @IsBoolean() overdue?: boolean;
  @ApiPropertyOptional() @IsOptional() @toBool() @IsBoolean() urgent?: boolean;
  @ApiPropertyOptional({ enum: EmailCategoryDto })
  @IsOptional()
  @IsEnum(EmailCategoryDto)
  category?: EmailCategoryDto;
  @ApiPropertyOptional({
    description: 'Search subject, sender and message text (min 2 characters)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q?: string;
}

export class AssignThreadDto {
  @ApiProperty({ description: 'Employee id of the new owner' }) @IsUUID() employeeId: string;
  @ApiPropertyOptional({ description: 'Overrides the category timer (minutes of working time)' })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(2880)
  slaMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) reason?: string;
}

export class ThreadStatusDto {
  @ApiProperty({ enum: ['IN_PROGRESS', 'CLOSED'] })
  @IsEnum(EmailThreadStatusDto)
  status: EmailThreadStatusDto;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) reason?: string;
}

export class PauseThreadDto {
  @ApiProperty() @Trim() @IsString() @MinLength(3) @MaxLength(200) reason: string;
}

export class LinkThreadDto {
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() clientId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() vendorId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() enquiryId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() placementId?: string | null;
}

export class SetCategoryDto {
  @ApiProperty({ enum: EmailCategoryDto }) @IsEnum(EmailCategoryDto) category: EmailCategoryDto;
}

export class NoteDto {
  @ApiProperty() @Trim() @IsString() @MinLength(1) @MaxLength(4000) body: string;
}

export class AccountListQueryDto {
  @ApiPropertyOptional() @IsOptional() @toBool() @IsBoolean() includeInactive?: boolean;
}

export class ConnectAccountDto {
  @ApiProperty({ description: 'Mailbox address (must be in an allowed company domain)' })
  @Trim()
  @IsString()
  @MaxLength(150)
  address: string;
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(100) displayName?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ownerEmployeeId?: string;
  @ApiPropertyOptional({ enum: ['ZOHO_API', 'IMAP_SMTP'], default: 'ZOHO_API' })
  @IsOptional()
  @IsEnum({ ZOHO_API: 'ZOHO_API', IMAP_SMTP: 'IMAP_SMTP' })
  provider?: 'ZOHO_API' | 'IMAP_SMTP';
  @ApiPropertyOptional({ description: 'IMAP_SMTP fallback only' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  imapHost?: string;
  @ApiPropertyOptional({ description: 'IMAP_SMTP fallback only' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  smtpHost?: string;
  @ApiPropertyOptional({ description: 'IMAP_SMTP fallback only; stored encrypted' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;
}

export class AccessGrantDto {
  @ApiProperty() @IsUUID() employeeId: string;
  @ApiProperty() @IsBoolean() canSend: boolean;
}

export class UpdateAccountDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(100) displayName?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() ownerEmployeeId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(5) @Max(2880) defaultSlaMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() aiConsent?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoAck?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() restricted?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional({ type: [AccessGrantDto], description: 'Replaces the grant list' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AccessGrantDto)
  grants?: AccessGrantDto[];
}

export class DisconnectAccountDto {
  @ApiProperty() @Trim() @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

export class DraftRequestDto {
  @ApiPropertyOptional({ enum: ['en', 'hi'] })
  @IsOptional()
  @IsEnum({ en: 'en', hi: 'hi' })
  language?: 'en' | 'hi';
  @ApiPropertyOptional({ enum: ['formal', 'friendly', 'brief'] })
  @IsOptional()
  @IsEnum({ formal: 'formal', friendly: 'friendly', brief: 'brief' })
  tone?: 'formal' | 'friendly' | 'brief';
  @ApiPropertyOptional({ description: 'What the reply should say (optional guidance)' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(1000)
  intent?: string;
}

export class ManualDraftDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) subject?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(20_000) body: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  to?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  cc?: string[];
}

export class UpdateDraftDto {
  @ApiPropertyOptional() @IsOptional() @Trim() @IsString() @MaxLength(300) subject?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(20_000) body?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  to?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  cc?: string[];
}

export class ScorecardQueryDto {
  @ApiPropertyOptional({ description: 'ISO date, default 30 days ago' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  from?: string;
  @ApiPropertyOptional({ description: 'ISO date, default today' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
}

export class DigestQueryDto {
  @ApiPropertyOptional({ description: 'ISO date, default today' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  date?: string;
}

/** Re-enter the caller's own password to reveal a stored mailbox secret. Never logged (pino redacts `currentPassword`). */
export class RevealSecretDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) currentPassword!: string;
}
