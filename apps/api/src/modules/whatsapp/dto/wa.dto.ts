import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ConversationStatus,
  DeliveryStatus,
  Language,
  TemplateCategory,
  TemplateStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
  ArrayMaxSize,
} from 'class-validator';
import { CursorQueryDto, PageQueryDto } from '../../../common/dto/pagination.dto';

const toBool = ({ value }: { value: unknown }) =>
  value === 'true' || value === true ? true : value === 'false' || value === false ? false : value;

// ---------------------------------------------------------------- templates
export class TemplateListQueryDto extends PageQueryDto {
  @IsOptional() @IsString() @MaxLength(60) code?: string;
  @IsOptional() @IsEnum(Language) language?: Language;
  @IsOptional() @IsEnum(TemplateStatus) status?: TemplateStatus;
  @IsOptional() @IsEnum(TemplateCategory) category?: TemplateCategory;
}

export class ReplyTemplateListQueryDto {
  @IsOptional() @IsEnum(Language) language?: Language;
  @IsOptional() @IsEnum(TemplateCategory) category?: TemplateCategory;
}

export class ButtonDto {
  @IsIn(['FLOW', 'URL', 'CALL', 'QUICK_REPLY']) type!: 'FLOW' | 'URL' | 'CALL' | 'QUICK_REPLY';
  @IsString() @MaxLength(25) text!: string;
  @IsOptional() @IsString() @MaxLength(40) variable?: string;
}

export class CreateTemplateDto {
  @Matches(/^[a-z][a-z0-9_]{2,59}$/) code!: string;
  @IsEnum(Language) language!: Language;
  @IsEnum(TemplateCategory) category!: TemplateCategory;
  @IsString() @MinLength(5) @MaxLength(1024) body!: string;
  @IsOptional() @Matches(/^[a-z][a-z0-9_]{2,99}$/) waTemplateName?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => ButtonDto)
  buttons?: ButtonDto[];
}

export class UpdateTemplateDto {
  @IsOptional() @IsEnum(TemplateCategory) category?: TemplateCategory;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(1024) body?: string;
  @IsOptional() @Matches(/^[a-z][a-z0-9_]{2,99}$/) waTemplateName?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => ButtonDto)
  buttons?: ButtonDto[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class PreviewTemplateDto {
  @IsOptional() @IsObject() vars?: Record<string, string | number>;
}

// ---------------------------------------------------------------- delivery log
export class MessageListQueryDto extends CursorQueryDto {
  @IsOptional() @IsIn(['WHATSAPP', 'PUSH', 'SMS', 'EMAIL', 'DESKTOP', 'INAPP']) channel?: string;
  @IsOptional() @IsEnum(DeliveryStatus) status?: DeliveryStatus;
  @IsOptional() @IsString() @MaxLength(40) entityType?: string;
  @IsOptional() @IsUUID() entityId?: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsString() @MaxLength(60) templateCode?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

export class CostSummaryQueryDto {
  @ApiPropertyOptional({ example: '2026-12' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month?: string;
  @IsOptional() @IsUUID() branchId?: string;
}

// ---------------------------------------------------------------- inbox
export class ConversationListQueryDto extends CursorQueryDto {
  @IsOptional() @IsEnum(ConversationStatus) status?: ConversationStatus;
  @ApiPropertyOptional({ description: 'me = conversations assigned to the caller' })
  @IsOptional()
  @IsIn(['me'])
  assignedTo?: 'me';
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @Transform(toBool) @IsBoolean() unread?: boolean;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

export class MessageCursorDto extends CursorQueryDto {}

export class ReplyDto {
  @ApiPropertyOptional({ description: 'Free text; only inside the 24-hour window' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  text?: string;
  @ApiPropertyOptional({ description: 'Approved template code, used when the window is closed' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  templateCode?: string;
  @IsOptional() @IsObject() vars?: Record<string, string | number>;
}

export class AssignDto {
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsUUID() branchId?: string;
}

export class LinkDto {
  @IsOptional() @IsUUID() enquiryId?: string;
  @IsOptional() @IsUUID() placementId?: string;
  @IsOptional() @IsUUID() vendorId?: string;
  @ApiPropertyOptional({ description: 'Remove the existing requirement link' })
  @IsOptional()
  @IsBoolean()
  unlinkRequirement?: boolean;
}

export class ResolveDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

// ---------------------------------------------------------------- quick replies
export class QuickReplyQueryDto {
  @IsOptional() @IsEnum(Language) language?: Language;
  @IsOptional() @Transform(toBool) @IsBoolean() all?: boolean;
}

export class CreateQuickReplyDto {
  @Matches(/^[a-z][a-z0-9_]{1,39}$/) code!: string;
  @IsEnum(Language) language!: Language;
  @IsString() @MinLength(1) @MaxLength(80) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) body!: string;
}

export class UpdateQuickReplyDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) title?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(1000) body?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class WebhookEventQueryDto extends CursorQueryDto {
  @IsOptional() @IsString() @MaxLength(15) status?: string;
}
