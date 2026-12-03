import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { BlacklistService } from './blacklist.service';
import {
  ApproveBlacklistDto,
  BlacklistCheckQueryDto,
  BlacklistListQueryDto,
  CreateBlacklistDto,
  DecisionNoteDto,
  ReinstatementRequestDto,
} from './dto/blacklist.dto';

@ApiTags('blacklist')
@ApiBearerAuth()
@Controller('blacklist')
export class BlacklistController {
  constructor(private readonly svc: BlacklistService) {}

  @Get()
  @RequirePermissions('blacklist.view')
  @ApiOperation({
    summary:
      'Register: entries in the caller scope (entityType, kind, status, active, pendingMine)',
  })
  list(@Query() q: BlacklistListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  // declared before ':id' so "check" is not read as an id
  @Get('check')
  @Authenticated()
  @ApiOperation({
    summary: 'Is this vendor / owner / vehicle / driver blocked right now? (app forms)',
  })
  check(@Query() q: BlacklistCheckQueryDto) {
    return this.svc.check(q);
  }

  @Get(':id')
  @RequirePermissions('blacklist.view')
  @ApiOperation({ summary: 'Entry with its approval history' })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Post()
  @RequirePermissions('blacklist.request')
  @ApiOperation({ summary: 'Request a blacklist or suspension (REQUESTED, waits for approval)' })
  request(@Body() dto: CreateBlacklistDto, @CurrentUser() user: AuthUser) {
    return this.svc.request(dto, user);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermissions('blacklist.approve')
  @ApiOperation({
    summary: 'Approve: ACTIVE, or APPROVED_SCHEDULED when effectiveFrom is in the future',
  })
  approve(
    @UuidParam() id: string,
    @Body() dto: ApproveBlacklistDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.approve(id, dto, user);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermissions('blacklist.approve')
  reject(@UuidParam() id: string, @Body() dto: DecisionNoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.reject(id, dto, user);
  }

  @Post(':id/request-reinstatement')
  @HttpCode(200)
  @RequirePermissions('blacklist.request')
  @ApiOperation({ summary: 'ACTIVE -> REINSTATEMENT_REQUESTED (still blocks until approved)' })
  requestReinstatement(
    @UuidParam() id: string,
    @Body() dto: ReinstatementRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.requestReinstatement(id, dto, user);
  }

  @Post(':id/reinstate')
  @HttpCode(200)
  @RequirePermissions('blacklist.approve')
  reinstate(
    @UuidParam() id: string,
    @Body() dto: ApproveBlacklistDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.reinstate(id, dto, user);
  }

  @Post(':id/reinstate/reject')
  @HttpCode(200)
  @RequirePermissions('blacklist.approve')
  rejectReinstatement(
    @UuidParam() id: string,
    @Body() dto: DecisionNoteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.rejectReinstatement(id, dto, user);
  }
}
