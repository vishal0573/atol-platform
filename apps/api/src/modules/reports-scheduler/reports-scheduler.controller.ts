import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import {
  CreateReportScheduleDto,
  ReportRunsQueryDto,
  UpdateReportScheduleDto,
} from './dto/reports.dto';
import { REPORT_KINDS } from './report-kinds';
import { ReportsSchedulerService } from './reports-scheduler.service';

/** Scheduled report emails (M20, ATOL-607). */
@ApiTags('report-schedules')
@ApiBearerAuth()
@Controller('report-schedules')
export class ReportsSchedulerController {
  constructor(private readonly svc: ReportsSchedulerService) {}

  @Get('kinds')
  @RequirePermissions('reports.schedule')
  @ApiOperation({ summary: 'Reports that can be scheduled for the caller (permissions they hold)' })
  kinds(@CurrentUser() user: AuthUser) {
    return {
      data: Object.values(REPORT_KINDS)
        .filter((k) => k.needs.every((p) => user.permissions.has(p)))
        .map((k) => ({ key: k.key, hasAttachment: !!k.register })),
    };
  }

  @Get()
  @RequirePermissions('reports.schedule')
  @ApiOperation({ summary: 'Report schedules (all for company scope, otherwise own)' })
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user);
  }

  @Post()
  @RequirePermissions('reports.schedule')
  @ApiOperation({
    summary: 'Create a schedule: report, cadence (IST), period window, recipient roles',
  })
  create(@Body() dto: CreateReportScheduleDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(user, dto);
  }

  @Patch(':id')
  @RequirePermissions('reports.schedule')
  @ApiOperation({ summary: 'Change a schedule' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportScheduleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(200)
  @RequirePermissions('reports.schedule')
  @ApiOperation({ summary: 'Deactivate a schedule (history is kept)' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.svc.deactivate(user, id);
  }

  @Post(':id/run')
  @HttpCode(200)
  @RequirePermissions('reports.schedule')
  @ApiOperation({
    summary: 'Send now: a manual run to the recipients, each with their own permissions',
  })
  run(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.svc.runNow(user, id);
  }

  @Get(':id/runs')
  @RequirePermissions('reports.schedule')
  @ApiOperation({ summary: 'Run log: per recipient sent, skipped (with reason) or failed' })
  runs(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ReportRunsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.runs(user, id, q);
  }
}
