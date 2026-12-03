import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
  StaffOnly,
} from '../../common/decorators/auth.decorators';
import { AppException } from '../../common/exceptions/app.exception';
import {
  InactiveBrokersQueryDto,
  LeaderboardQueryDto,
  LeagueQueryDto,
  ScorePeriodDto,
  ScorecardDetailQueryDto,
  ScorecardListQueryDto,
  SetScoreWeightsDto,
} from './dto/scorecards.dto';
import { ScorecardsService, SubjectType } from './scorecards.service';

const subjectOf = (raw: string): SubjectType => {
  const s = raw.toUpperCase();
  if (s !== 'EMPLOYEE' && s !== 'BRANCH' && s !== 'VENDOR') throw new AppException('NOT_FOUND');
  return s;
};

/** Scorecards, league tables, inactive brokers and the vendor leaderboard (M10 / M23, ATOL-601 / 602 / 615). */
@ApiTags('scorecards')
@ApiBearerAuth()
@Controller()
export class ScorecardsController {
  constructor(private readonly svc: ScorecardsService) {}

  @Get('scorecards')
  @RequirePermissions('scores.view')
  @ApiOperation({
    summary:
      'Scorecards of one subject type (EMPLOYEE, BRANCH, VENDOR) for a day, week or month snapshot or a custom range, ranked, inside the data scope',
  })
  list(@Query() q: ScorecardListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(user, q);
  }

  @Get('scorecards/league')
  @RequirePermissions('scores.league')
  @ApiOperation({
    summary:
      'League table by branch, region, zone or employee with rank, trend arrow and drill target',
  })
  league(@Query() q: LeagueQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.league(user, q);
  }

  @Get('scorecards/inactive-brokers')
  @RequirePermissions('scores.view', 'vendors.view')
  @ApiOperation({ summary: 'Brokers with no quote or activity for N days, inside the data scope' })
  inactive(@Query() q: InactiveBrokersQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.inactiveBrokers(user, q);
  }

  @Get('scorecards/config')
  @Authenticated()
  @StaffOnly()
  @ApiOperation({
    summary: 'Measures, weights (current and default) and thresholds of the score formula',
  })
  config() {
    return this.svc.config();
  }

  @Put('scorecards/config')
  @RequirePermissions('scores.config')
  @ApiOperation({
    summary:
      'Set the weights of one subject type (must total 100); applies from the next recompute',
  })
  setWeights(@Body() dto: SetScoreWeightsDto, @CurrentUser() user: AuthUser) {
    return this.svc.setWeights(user, dto);
  }

  @Post('scorecards/refresh')
  @HttpCode(200)
  @RequirePermissions('scores.config')
  @ApiOperation({ summary: 'Recompute every snapshot now (the nightly job does it at 02:00 IST)' })
  async refreshAll() {
    return this.svc.nightly();
  }

  @Get('scorecards/me')
  @Authenticated()
  @ApiOperation({ summary: 'Partner app: own score, rank and quote speed for the month' })
  me(@CurrentUser() user: AuthUser) {
    return this.svc.mine(user);
  }

  @Get('scorecards/:subjectType/:subjectId')
  @RequirePermissions('scores.view')
  @ApiOperation({ summary: 'One scorecard with trend and measures (counts beside percentages)' })
  detail(
    @Param('subjectType') type: string,
    @Param('subjectId', ParseUUIDPipe) id: string,
    @Query() q: ScorecardDetailQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.detail(user, subjectOf(type), id, q);
  }

  @Post('scorecards/:subjectType/:subjectId/refresh')
  @HttpCode(200)
  @RequirePermissions('scores.view')
  @ApiOperation({ summary: 'Recompute this entity only; once a minute per user' })
  refresh(
    @Param('subjectType') type: string,
    @Param('subjectId', ParseUUIDPipe) id: string,
    @Query() q: ScorePeriodDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.refreshOne(user, subjectOf(type), id, q);
  }

  @Get('vendors/:id/scorecard')
  @RequirePermissions('vendors.view', 'scores.view')
  @ApiOperation({ summary: 'Broker scorecard with trend (alias of /scorecards/VENDOR/{id})' })
  vendor(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ScorecardDetailQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.detail(user, 'VENDOR', id, q);
  }

  @Get('leaderboard/vendors')
  @Authenticated()
  @ApiOperation({
    summary:
      'Monthly vendor leaderboard (top 10, no rates); staff need scores.league, partners see their own rank',
  })
  leaderboard(@Query() q: LeaderboardQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.leaderboard(user, q);
  }
}
