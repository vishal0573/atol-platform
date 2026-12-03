import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { ConfirmDraftDto, DraftListQueryDto } from './dto/rate-reading.dto';
import { RateReadingService } from './rate-reading.service';

@ApiTags('whatsapp-rate-reading')
@ApiBearerAuth()
@Controller()
export class RateReadingController {
  constructor(private readonly svc: RateReadingService) {}

  @Get('wa/rate-drafts')
  @RequirePermissions('wa.inbox')
  @ApiOperation({
    summary: 'Rates read from vendor WhatsApp replies, waiting for a person (scope-limited)',
  })
  list(@Query() q: DraftListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post('wa/messages/:id/extract-rate')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  @ApiOperation({
    summary:
      'Read the rate in an inbound message again (rules, then AI when allowed); creates a DRAFT only',
  })
  extract(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.extract(id, user);
  }

  @Post('wa/rate-drafts/:id/dismiss')
  @HttpCode(200)
  @RequirePermissions('wa.reply')
  dismiss(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.dismiss(id, user);
  }

  @Post('quotes/from-whatsapp')
  @HttpCode(200)
  @RequirePermissions('quotes.assist')
  @ApiOperation({
    summary:
      'Confirm a draft into a quote (source WA_REPLY, entered by the caller). 409 CONFIRMATION_REQUIRED for a strong outlier; blacklisted vendors are refused',
  })
  confirm(@Body() dto: ConfirmDraftDto, @CurrentUser() user: AuthUser) {
    return this.svc.confirm(dto, user);
  }
}
