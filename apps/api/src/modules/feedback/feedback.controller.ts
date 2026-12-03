import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { FeedbackListQueryDto, SubmitFeedbackDto } from './dto/feedback.dto';
import { FeedbackService } from './feedback.service';

/** Client feedback (M23, ATOL-615). */
@ApiTags('feedback')
@Controller()
export class FeedbackController {
  constructor(private readonly svc: FeedbackService) {}

  @Post('placements/:id/feedback-request')
  @ApiBearerAuth()
  @RequirePermissions('placements.confirm')
  @ApiOperation({
    summary: 'One-time rating link for a completed placement (only the newest link works)',
  })
  request(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.svc.createRequest(user, id);
  }

  @Get('feedback')
  @ApiBearerAuth()
  @RequirePermissions('feedback.view')
  @ApiOperation({ summary: 'Client feedback inside the data scope with average and star split' })
  list(@Query() q: FeedbackListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(user, q);
  }

  @Get('public/feedback/:token')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rating page data for a client link (placement number and route only)' })
  info(@Param('token') token: string) {
    return this.svc.publicInfo(token);
  }

  @Post('public/feedback/:token')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Client rating 1 to 5 with an optional comment; the link works once' })
  submit(@Param('token') token: string, @Body() dto: SubmitFeedbackDto) {
    return this.svc.submit(token, dto);
  }
}
