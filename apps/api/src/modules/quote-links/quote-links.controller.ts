import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import { IssueQuoteLinkDto, LinkDeclineDto, LinkQuoteDto } from './dto/quote-links.dto';
import { QuoteLinksService } from './quote-links.service';

@ApiTags('quote-links')
@Controller()
export class QuoteLinksController {
  constructor(private readonly svc: QuoteLinksService) {}

  @Post('quote-links')
  @ApiBearerAuth()
  @RequirePermissions('quotes.assist')
  @ApiOperation({
    summary:
      'Issue a one-time quote link for one vendor and one open requirement (token returned once)',
  })
  issue(@Body() dto: IssueQuoteLinkDto, @CurrentUser() user: AuthUser) {
    return this.svc.issue(dto, user);
  }

  // Public: the token is the credential. Unknown tokens are 404 with no detail; used / expired are 410.
  @Get('public/quote-links/:token')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Public: load summary for the link (no client name, rates or other vendors)',
  })
  summary(@Param('token') token: string) {
    return this.svc.summary(token);
  }

  @Post('public/quote-links/:token/quotes')
  @HttpCode(200)
  @Public()
  @IdempotencyRequired()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public: submit the quote; the link works once (source LINK)' })
  submit(@Param('token') token: string, @Body() dto: LinkQuoteDto) {
    return this.svc.submit(token, dto);
  }

  @Post('public/quote-links/:token/decline')
  @HttpCode(200)
  @Public()
  @IdempotencyRequired()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public: cannot supply; consumes the link' })
  decline(@Param('token') token: string, @Body() dto: LinkDeclineDto) {
    return this.svc.decline(token, dto);
  }
}
