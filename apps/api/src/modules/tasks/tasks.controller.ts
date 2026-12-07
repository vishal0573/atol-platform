import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import {
  CompleteTaskDto,
  EscalateTaskDto,
  PauseTaskDto,
  ReassignTaskDto,
  TaskListQueryDto,
} from './dto/tasks.dto';
import { TaskActions } from './task-actions.service';
import { TasksService } from './tasks.service';

@ApiTags('tasks')
@ApiBearerAuth()
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly svc: TasksService,
    private readonly actions: TaskActions,
  ) {}

  @Get()
  @RequirePermissions('tasks.view')
  @ApiOperation({
    summary:
      'Tasks in the caller data scope (mine, team, status, type, branchId, overdue, minLevel); rows carry remainingSec (working-hours aware) and the actions the caller may take',
  })
  list(@Query() q: TaskListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Get(':id')
  @RequirePermissions('tasks.view')
  @ApiOperation({ summary: 'Task with escalations and event history' })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Post(':id/acknowledge')
  @HttpCode(200)
  @RequirePermissions('tasks.ack')
  @IdempotencyRequired()
  @ApiOperation({ summary: 'Acknowledge: stops the acknowledgement escalation jobs' })
  acknowledge(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.actions.acknowledge(id, user);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @RequirePermissions('tasks.ack')
  complete(@UuidParam() id: string, @Body() dto: CompleteTaskDto, @CurrentUser() user: AuthUser) {
    return this.actions.complete(id, dto, user);
  }

  @Post(':id/pause')
  @HttpCode(200)
  @RequirePermissions('tasks.pause')
  @ApiOperation({ summary: 'Pause the clock with a reason (paused time is excluded)' })
  pause(@UuidParam() id: string, @Body() dto: PauseTaskDto, @CurrentUser() user: AuthUser) {
    return this.actions.pause(id, dto, user);
  }

  @Post(':id/resume')
  @HttpCode(200)
  @RequirePermissions('tasks.pause')
  resume(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.actions.resume(id, user);
  }

  @Post(':id/reassign')
  @HttpCode(200)
  @RequirePermissions('tasks.reassign')
  @ApiOperation({
    summary: 'Reassign (BM and above); history of owners is kept, the clock does not reset',
  })
  reassign(@UuidParam() id: string, @Body() dto: ReassignTaskDto, @CurrentUser() user: AuthUser) {
    return this.actions.reassign(id, dto, user);
  }

  @Post(':id/escalate')
  @HttpCode(200)
  @RequirePermissions('tasks.escalate')
  @ApiOperation({ summary: 'Manual escalation / need help (reason mandatory, rate limited)' })
  escalate(@UuidParam() id: string, @Body() dto: EscalateTaskDto, @CurrentUser() user: AuthUser) {
    return this.actions.escalate(id, dto, user);
  }

  @Post(':id/escalations/:level/acknowledge')
  @HttpCode(200)
  @RequirePermissions('tasks.ack')
  acknowledgeEscalation(
    @UuidParam() id: string,
    @Param('level', ParseIntPipe) level: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.actions.acknowledgeEscalation(id, level, user);
  }
}
