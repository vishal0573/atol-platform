import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AskService } from './ask.service';
import {
  AskDto,
  ConfirmPromiseDto,
  DetectPromisesDto,
  OutlookQueryDto,
  SuggestQueryDto,
} from './dto/ai-extras.dto';
import { OutlookService } from './outlook.service';
import { PromisesService } from './promises.service';
import { VendorSuggestService } from './vendor-suggest.service';

/** AI Phase 2 extras (ATOL-621). Each endpoint answers 503 AI_DISABLED until its flag in `ai.extras` is on. */
@ApiTags('ai-extras')
@ApiBearerAuth()
@Controller()
export class AiExtrasController {
  constructor(
    private readonly suggest: VendorSuggestService,
    private readonly asks: AskService,
    private readonly promises: PromisesService,
    private readonly outlook: OutlookService,
  ) {}

  @Get('ai/vendor-suggestions')
  @RequirePermissions('ai.ask')
  @ApiOperation({
    summary: 'Ranked vendor suggestions for an open requirement (platform order, AI wording)',
  })
  suggestions(@Query() q: SuggestQueryDto, @CurrentUser() user: AuthUser) {
    return this.suggest.suggest(q, user);
  }

  @Post('analytics/ask')
  @HttpCode(200)
  @RequirePermissions('ai.ask')
  @ApiOperation({
    summary: 'Ask a question in plain language; 422 AI_QUESTION_REFUSED for forbidden fields',
  })
  ask(@Body() dto: AskDto, @CurrentUser() user: AuthUser) {
    return this.asks.ask(dto, user);
  }

  @Post('ai/promises/detect')
  @HttpCode(200)
  @RequirePermissions('ai.use')
  @ApiOperation({ summary: 'Find commitments in a message I sent (suggestions only)' })
  detect(@Body() dto: DetectPromisesDto, @CurrentUser() user: AuthUser) {
    return this.promises.detect(dto, user);
  }

  @Post('ai/promises/confirm')
  @RequirePermissions('ai.use')
  @ApiOperation({
    summary: 'Confirm one suggested promise: creates my follow-up with its reminders',
  })
  confirm(@Body() dto: ConfirmPromiseDto, @CurrentUser() user: AuthUser) {
    return this.promises.confirm(dto, user);
  }

  @Get('rates/outlook')
  @RequirePermissions('rates.view')
  @ApiOperation({ summary: 'Indicative seasonal rate outlook (needs 12 months of history)' })
  rateOutlook(@Query() q: OutlookQueryDto, @CurrentUser() user: AuthUser) {
    return this.outlook.outlook(q, user);
  }
}
