import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
} from '../../common/decorators/auth.decorators';
import { DrilldownService } from './drilldown.service';
import { DrillQueryDto, HeatmapQueryDto, TrendAlertsQueryDto } from './dto/drilldown.dto';
import { SetTrendConfigDto } from './dto/trend-config.dto';
import { TrendService } from './trend.service';

/** Advanced analytics: drill-down with period comparison, route x month heatmaps, trend alerts (M20, ATOL-609 / 610). */
@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class DrilldownController {
  constructor(
    private readonly drill: DrilldownService,
    private readonly trend: TrendService,
  ) {}

  @Get('drill')
  @RequirePermissions('analytics.advanced')
  @ApiOperation({
    summary:
      'Drill company to zone to branch to executive: enquiry and placement figures per row, optional comparison period, and the reconciliation of children against the parent',
  })
  drillDown(@Query() q: DrillQueryDto, @CurrentUser() user: AuthUser) {
    return this.drill.drill(user, q);
  }

  @Get('heatmap')
  @RequirePermissions('analytics.advanced')
  @ApiOperation({
    summary:
      'Route x month heatmap (24 months): `kind=volume` completed lines, `kind=rate` average rate (needs rates.view)',
  })
  heatmap(@Query() q: HeatmapQueryDto, @CurrentUser() user: AuthUser) {
    return this.drill.heatmap(user, q);
  }

  @Get('trend-alerts')
  @RequirePermissions('analytics.advanced')
  @ApiOperation({
    summary: 'Route average moves beyond the threshold, newest first (amounts need rates.view)',
  })
  alerts(@Query() q: TrendAlertsQueryDto, @CurrentUser() user: AuthUser) {
    return this.trend.list(user, q);
  }

  @Get('trend-alerts/config')
  @RequirePermissions('analytics.advanced')
  @ApiOperation({ summary: 'Trend alert threshold, windows, minimum sample and notified roles' })
  config() {
    return this.trend.config();
  }

  @Put('trend-alerts/config')
  @RequirePermissions('analytics.config')
  @CoveredByChangeKind('TREND_ALERTS')
  @ApiOperation({
    summary: 'Change the trend alert settings (audited through the settings registry)',
  })
  setConfig(@Body() dto: SetTrendConfigDto, @CurrentUser() user: AuthUser) {
    return this.trend.setConfig(user, dto);
  }
}
