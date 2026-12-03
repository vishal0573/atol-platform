import { Body, Controller, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import {
  CreateFollowUpDto,
  DoneFollowUpDto,
  FollowUpListQueryDto,
  UpdateFollowUpDto,
} from './dto/followups.dto';
import { FollowupsService } from './followups.service';

@ApiTags('follow-ups')
@ApiBearerAuth()
@Controller('follow-ups')
export class FollowupsController {
  constructor(private readonly svc: FollowupsService) {}

  @Get()
  @RequirePermissions('tasks.view')
  @ApiOperation({
    summary: 'Follow-up calendar in the caller scope (status, kind, owner, client, from, to, mine)',
  })
  list(@Query() q: FollowUpListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Get(':id')
  @RequirePermissions('tasks.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Post()
  @RequirePermissions('tasks.view')
  @ApiOperation({
    summary: 'Create a follow-up; a past due time needs confirmPast (409 CONFIRMATION_REQUIRED)',
  })
  create(@Body() dto: CreateFollowUpDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('tasks.view')
  update(@UuidParam() id: string, @Body() dto: UpdateFollowUpDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }

  @Post(':id/done')
  @HttpCode(200)
  @RequirePermissions('tasks.view')
  done(@UuidParam() id: string, @Body() dto: DoneFollowUpDto, @CurrentUser() user: AuthUser) {
    return this.svc.done(id, dto.note, user);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('tasks.view')
  cancel(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.cancel(id, user);
  }
}
