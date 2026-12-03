import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import {
  AssignDto,
  ConversationListQueryDto,
  CreateQuickReplyDto,
  LinkDto,
  MessageCursorDto,
  PreviewTemplateDto,
  ReplyTemplateListQueryDto,
  QuickReplyQueryDto,
  ReplyDto,
  ResolveDto,
  UpdateQuickReplyDto,
} from './dto/wa.dto';
import { TemplatesService } from './templates.service';
import { WhatsAppConfig } from './core/whatsapp.config';
import { InboxService } from './inbox.service';
import { QuickRepliesService } from './quick-replies.service';

/** Shared WhatsApp inbox (docs/architecture/03-api-spec.md section on WhatsApp). Scope: conversations of the caller's branches. */
@ApiTags('whatsapp-inbox')
@ApiBearerAuth()
@Controller('wa/conversations')
export class InboxController {
  constructor(private readonly svc: InboxService) {}

  @Get()
  @RequirePermissions('wa.inbox')
  @ApiOperation({
    summary:
      'Conversations (cursor): status, assignedTo=me, branchId, unread=true, q. Rows carry windowOpen and the reply clock',
  })
  list(@Query() q: ConversationListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(user, q);
  }

  @Get('unread-count')
  @RequirePermissions('wa.inbox')
  unread(@CurrentUser() user: AuthUser) {
    return this.svc.unreadCounts(user);
  }

  @Get(':id')
  @RequirePermissions('wa.inbox')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(user, id);
  }

  @Get(':id/messages')
  @RequirePermissions('wa.inbox')
  messages(@UuidParam() id: string, @Query() q: MessageCursorDto, @CurrentUser() user: AuthUser) {
    return this.svc.messages(user, id, q);
  }

  @Post(':id/read')
  @HttpCode(204)
  @RequirePermissions('wa.inbox')
  async read(@UuidParam() id: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.svc.markRead(user, id);
  }

  @Post(':id/messages')
  @RequirePermissions('wa.reply')
  @IdempotencyRequired()
  @ApiOperation({
    summary:
      'Reply: {text} inside the 24 h window, else {templateCode, vars}; 422 WA_WINDOW_CLOSED outside it',
  })
  reply(
    @UuidParam() id: string,
    @Body() dto: ReplyDto,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.svc.reply(user, id, dto, key);
  }

  @Post(':id/assign')
  @HttpCode(200)
  @RequirePermissions('wa.inbox')
  assign(@UuidParam() id: string, @Body() dto: AssignDto, @CurrentUser() user: AuthUser) {
    return this.svc.assign(user, id, dto);
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  resolve(@UuidParam() id: string, @Body() dto: ResolveDto, @CurrentUser() user: AuthUser) {
    return this.svc.setStatus(user, id, 'RESOLVED', dto.note);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  reopen(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.setStatus(user, id, 'REOPEN');
  }

  @Post(':id/link')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  link(@UuidParam() id: string, @Body() dto: LinkDto, @CurrentUser() user: AuthUser) {
    return this.svc.link(user, id, dto);
  }
}

@ApiTags('whatsapp-inbox')
@ApiBearerAuth()
@Controller('quick-replies')
export class QuickRepliesController {
  constructor(private readonly svc: QuickRepliesService) {}

  @Get()
  @RequirePermissions('wa.inbox')
  list(@Query() q: QuickReplyQueryDto) {
    return this.svc.list(q);
  }

  @Post()
  @RequirePermissions('comms.templates')
  create(@Body() dto: CreateQuickReplyDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('comms.templates')
  update(@UuidParam() id: string, @Body() dto: UpdateQuickReplyDto) {
    return this.svc.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('comms.templates')
  async remove(@UuidParam() id: string): Promise<void> {
    await this.svc.remove(id);
  }
}

/** Read-only helpers for the inbox: connection flag (`wa.inbox`) and the approved templates a replier may use (`wa.reply`). */
@ApiTags('whatsapp-inbox')
@ApiBearerAuth()
@Controller('wa')
export class WaInboxSupportController {
  constructor(
    private readonly cfg: WhatsAppConfig,
    private readonly templates: TemplatesService,
  ) {}

  @Get('status')
  @RequirePermissions('wa.inbox')
  @ApiOperation({ summary: 'Is WhatsApp connected? Booleans only, never secrets or ids' })
  status() {
    return { connected: this.cfg.enabled && this.cfg.canSend };
  }

  @Get('templates/approved')
  @RequirePermissions('wa.reply')
  @ApiOperation({ summary: 'APPROVED, active templates for replying outside the 24 h window' })
  approved(@Query() q: ReplyTemplateListQueryDto) {
    return this.templates.listApproved(q);
  }

  @Post('templates/:id/preview')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  @ApiOperation({ summary: 'Render an approved template with the given variables' })
  preview(@UuidParam() id: string, @Body() dto: PreviewTemplateDto) {
    return this.templates.previewApproved(id, dto);
  }
}
