import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
  OperationalAction,
} from '../../common/decorators/auth.decorators';
import { CostService } from '../whatsapp/cost.service';
import { AnalyticsService } from './analytics.service';
import {
  CommunicationCostQueryDto,
  EnquiryFunnelQueryDto,
  LostBusinessQueryDto,
  PlacementFunnelQueryDto,
  SetTargetsDto,
  TargetsQueryDto,
  VehicleShareQueryDto,
} from './dto/analytics.dto';
import { RefreshService } from './refresh.service';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly svc: AnalyticsService,
    private readonly refresh: RefreshService,
    private readonly cost: CostService,
  ) {}

  @Get('funnel/enquiries')
  @RequirePermissions('analytics.funnels')
  @ApiOperation({
    summary:
      'Enquiry funnel (received, good rate, rate sent in time, rate not updated, converted) with counts, % of parent and of total, targets and the register filters behind every stage',
  })
  enquiryFunnel(@Query() q: EnquiryFunnelQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.enquiryFunnel(user, q);
  }

  @Get('funnel/placements')
  @RequirePermissions('analytics.funnels')
  @ApiOperation({
    summary:
      'Placement funnel with success rate (unit placements or vehicles), optional target and the register filters behind each stage',
  })
  placementFunnel(@Query() q: PlacementFunnelQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.placementFunnel(user, q);
  }

  @Get('vehicle-share')
  @RequirePermissions('analytics.funnels')
  @ApiOperation({
    summary:
      'Share of vehicles by source (own fleet, owner, broker, broker-owner), by month or branch',
  })
  vehicleShare(@Query() q: VehicleShareQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.vehicleShare(user, q);
  }

  @Get('lost-business')
  @RequirePermissions('analytics.funnels')
  @ApiOperation({ summary: 'Lost enquiries (or failed placements) by reason, client or month' })
  lostBusiness(@Query() q: LostBusinessQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.lostBusiness(user, q);
  }

  @Get('communication-cost')
  @RequirePermissions('comms.cost')
  @ApiOperation({
    summary:
      'Message cost per branch, channel and month for a range of months (GST separate); extends GET /messages/cost-summary',
  })
  communicationCost(@Query() q: CommunicationCostQueryDto, @CurrentUser() user: AuthUser) {
    return this.cost.monthlyReport(user, q);
  }

  @Get('targets')
  @RequirePermissions('analytics.funnels')
  @ApiOperation({ summary: 'Funnel targets (company, or the branch override); null = no target' })
  async targets(@Query() q: TargetsQueryDto) {
    return { branchId: q.branchId ?? null, targets: await this.svc.targetsFor(q.branchId) };
  }

  @Put('targets')
  @RequirePermissions('analytics.config')
  @CoveredByChangeKind('FUNNEL_TARGETS')
  @ApiOperation({
    summary: 'Set funnel targets, 0-100 or null to clear (company or one branch); audited',
  })
  setTargets(@Body() dto: SetTargetsDto, @CurrentUser() user: AuthUser) {
    return this.svc.setTargets(user, dto);
  }

  @Get('refresh-status')
  @RequirePermissions('analytics.config')
  @ApiOperation({ summary: 'When each analytics view was last refreshed' })
  async status() {
    return { data: await this.refresh.freshness() };
  }

  @Post('refresh')
  @HttpCode(200)
  @RequirePermissions('analytics.config')
  @OperationalAction()
  @ApiOperation({
    summary: 'Refresh the analytics views now (the scheduled job does this at 02:30 IST)',
  })
  run() {
    return this.refresh.refreshAll();
  }
}
