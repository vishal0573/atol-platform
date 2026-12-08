import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  OperationalAction,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { CostService } from './cost.service';
import { WhatsAppConfig } from './core/whatsapp.config';
import {
  CostSummaryQueryDto,
  CreateTemplateDto,
  MessageListQueryDto,
  PreviewTemplateDto,
  TemplateListQueryDto,
  UpdateTemplateDto,
  WebhookEventQueryDto,
} from './dto/wa.dto';
import { MessageLogService } from './message-log.service';
import { QualityService } from './quality.service';
import { TemplatesService } from './templates.service';
import { WebhookAdminService } from './webhook-admin.service';

@ApiTags('message-templates')
@ApiBearerAuth()
@Controller('message-templates')
export class TemplatesController {
  constructor(private readonly svc: TemplatesService) {}

  @Get()
  @RequirePermissions('comms.templates')
  list(@Query() q: TemplateListQueryDto) {
    return this.svc.list(q);
  }

  @Post()
  @RequirePermissions('comms.templates')
  create(@Body() dto: CreateTemplateDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get(':id')
  @RequirePermissions('comms.templates')
  get(@UuidParam() id: string) {
    return this.svc.get(id);
  }

  @Patch(':id')
  @RequirePermissions('comms.templates')
  update(@UuidParam() id: string, @Body() dto: UpdateTemplateDto) {
    return this.svc.update(id, dto);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermissions('comms.templates')
  @ApiOperation({
    summary: 'Submit to Meta for review (DRAFT / REJECTED); status then follows the webhook',
  })
  submit(@UuidParam() id: string) {
    return this.svc.submit(id);
  }

  @Post(':id/preview')
  @HttpCode(200)
  @RequirePermissions('comms.templates')
  preview(@UuidParam() id: string, @Body() dto: PreviewTemplateDto) {
    return this.svc.preview(id, dto);
  }
}

@ApiTags('messages')
@ApiBearerAuth()
@Controller('messages')
export class MessagesController {
  constructor(
    private readonly log: MessageLogService,
    private readonly cost: CostService,
  ) {}

  @Get()
  @RequirePermissions('comms.cost')
  @ApiOperation({
    summary:
      'Delivery log (cursor); filters channel, status, entityType, entityId, branchId, templateCode, from, to',
  })
  list(@Query() q: MessageListQueryDto, @CurrentUser() user: AuthUser) {
    return this.log.list(user, q);
  }

  @Get('cost-summary')
  @RequirePermissions('comms.cost')
  @ApiOperation({
    summary: 'Month cost by branch, channel, category and template; GST separate; budget status',
  })
  costSummary(@Query() q: CostSummaryQueryDto, @CurrentUser() user: AuthUser) {
    return this.cost.summary(user, q);
  }

  @Get(':id')
  @RequirePermissions('comms.cost')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.log.get(user, id);
  }

  @Post(':id/retry')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  retry(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.log.retry(user, id);
  }
}

@ApiTags('whatsapp-admin')
@ApiBearerAuth()
@Controller('admin')
export class WhatsAppAdminController {
  constructor(
    private readonly cfg: WhatsAppConfig,
    private readonly quality: QualityService,
    private readonly events: WebhookAdminService,
  ) {}

  @Get('whatsapp/status')
  @RequirePermissions('comms.templates')
  @ApiOperation({
    summary: 'Connection state (booleans only, never secrets), quality rating and messaging tier',
  })
  async status() {
    return {
      enabled: this.cfg.enabled,
      configured: {
        credentials: this.cfg.canSend,
        wabaId: !!this.cfg.wabaId,
        webhookSecret: !!this.cfg.appSecret,
        verifyToken: !!this.cfg.verifyToken,
        flowKey: !!this.cfg.flowPrivateKey(),
      },
      ...(await this.quality.current()),
    };
  }

  @Post('whatsapp/quality/refresh')
  @HttpCode(200)
  @RequirePermissions('comms.templates')
  refreshQuality() {
    return this.quality.refresh();
  }

  @Get('webhook-events')
  @RequirePermissions('integration.view')
  listEvents(@Query() q: WebhookEventQueryDto) {
    return this.events.list(q);
  }

  @Post('webhook-events/:id/replay')
  @HttpCode(200)
  @RequirePermissions('config.manage')
  @OperationalAction()
  replay(@Param('id') id: string) {
    return this.events.replay(id);
  }
}
