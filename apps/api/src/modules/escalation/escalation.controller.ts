import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import {
  EscalationBoardQueryDto,
  EscalationListQueryDto,
  SlaReportQueryDto,
} from '../tasks/dto/tasks.dto';
import { EscalationQuery } from './escalation-query.service';

@ApiTags('escalations')
@ApiBearerAuth()
@Controller('escalations')
export class EscalationController {
  constructor(private readonly q: EscalationQuery) {}

  @Get()
  @RequirePermissions('tasks.view')
  @ApiOperation({ summary: 'Fired escalations in scope (level, branchId, zoneId, period, toMe)' })
  list(@Query() q: EscalationListQueryDto, @CurrentUser() user: AuthUser) {
    return this.q.list(q, user);
  }

  @Get('sla-report')
  @RequirePermissions('tasks.sla_report')
  @ApiOperation({
    summary:
      'SLA breach report: fired ladder levels per branch and level with average delay (paused time excluded) and links to the records; own-only for Ops and Marketing',
  })
  slaReport(@Query() q: SlaReportQueryDto, @CurrentUser() user: AuthUser) {
    return this.q.slaReport(q, user);
  }

  @Get('board')
  @RequirePermissions('tasks.view')
  @ApiOperation({
    summary: 'Open, overdue and escalated task counts per branch or zone (red from level 2)',
  })
  board(@Query() q: EscalationBoardQueryDto, @CurrentUser() user: AuthUser) {
    return this.q.board(q, user);
  }
}
