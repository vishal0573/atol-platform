import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { AiService } from './ai.service';
import { AiFeaturesService } from './ai-features.service';
import { AiSettingsService } from './ai-settings.service';
import { BriefingService } from './briefing.service';
import {
  AiSettingsDto,
  BriefingQueryDto,
  OutcomeBodyDto,
  ParseEnquiryDto,
  TranslateDto,
} from './dto/ai.dto';

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly features: AiFeaturesService,
    private readonly settings: AiSettingsService,
    private readonly briefing: BriefingService,
  ) {}

  @Post('translate')
  @HttpCode(200)
  @RequirePermissions('ai.use')
  @ApiOperation({
    summary:
      'Translate English <-> Hindi; the original is returned unchanged. AI_* errors when unavailable',
  })
  translate(@Body() dto: TranslateDto, @CurrentUser() user: AuthUser) {
    return this.features.translate(user, dto);
  }

  @Get('briefing')
  @RequirePermissions('ai.briefing')
  @ApiOperation({ summary: "Today's briefing for the caller (null before it is generated)" })
  async today(@CurrentUser() user: AuthUser) {
    return (await this.briefing.today(user)) ?? null;
  }

  @Post('briefing')
  @HttpCode(200)
  @RequirePermissions('ai.briefing')
  @ApiOperation({
    summary:
      'Generate today briefing now (falls back to a plain list of the same figures when AI is unavailable)',
  })
  generate(@Query() q: BriefingQueryDto, @CurrentUser() user: AuthUser) {
    return this.briefing.generate(user, { force: q.force === true });
  }

  @Post('requests/:id/outcome')
  @HttpCode(200)
  @RequirePermissions('ai.use')
  @ApiOperation({
    summary: 'Record whether the user accepted, edited or rejected an AI suggestion',
  })
  outcome(@UuidParam() id: string, @Body() dto: OutcomeBodyDto, @CurrentUser() user: AuthUser) {
    return this.ai.setOutcome(id, dto.outcome, user);
  }

  @Get('usage')
  @RequirePermissions('config.ai')
  @ApiOperation({ summary: 'Month-to-date AI spend, cap and per-feature counts' })
  usage() {
    return this.ai.usage();
  }

  @Get('settings')
  @RequirePermissions('config.ai')
  getSettings() {
    return this.settings.get();
  }

  @Put('settings')
  @RequirePermissions('config.ai')
  @CoveredByChangeKind('AI_SETTINGS')
  @ApiOperation({
    summary:
      'Provider, models, per-feature switches, monthly cap and alert level (audited; the next call uses them)',
  })
  putSettings(@Body() dto: AiSettingsDto, @CurrentUser() user: AuthUser) {
    return this.settings.update(user, dto);
  }
}

@ApiTags('ai')
@ApiBearerAuth()
@Controller('enquiries')
export class EnquiryParseController {
  constructor(private readonly features: AiFeaturesService) {}

  @Post('parse')
  @HttpCode(200)
  @RequirePermissions('enquiries.create', 'ai.use')
  @ApiOperation({
    summary: 'Paste a customer message: returns a prefill for the enquiry form, nothing is created',
  })
  parse(@Body() dto: ParseEnquiryDto, @CurrentUser() user: AuthUser) {
    return this.features.parseEnquiry(user, dto.text);
  }
}
