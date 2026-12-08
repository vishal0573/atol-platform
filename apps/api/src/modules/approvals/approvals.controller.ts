import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { ApprovalDecisionDto, ApprovalListQueryDto, ReleaseClaimDto } from './approvals.dto';
import { ApprovalsService } from './approvals.service';

@ApiTags('approvals')
@ApiBearerAuth()
@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly svc: ApprovalsService) {}

  @Get('pending')
  @Authenticated() // vendors.approve and/or blacklist.approve, checked in the service (the guard needs all)
  @ApiOperation({
    summary: 'Approvals waiting for my decision in my scope (new vendor, blacklist, reinstatement)',
  })
  pending(@Query() q: ApprovalListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.pending(q, user);
  }

  @Get('mine')
  @Authenticated()
  @ApiOperation({
    summary: 'My deadline-extension and costlier-selection requests and their decisions',
  })
  mine(@CurrentUser() user: AuthUser) {
    return this.svc.mine(user);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Authenticated() // rank, self and scope rules in the service
  @ApiOperation({ summary: 'Approve a deadline extension or costlier selection (applies it)' })
  approve(
    @UuidParam() id: string,
    @Body() dto: ApprovalDecisionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.approve(id, dto, user);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Authenticated()
  @ApiOperation({
    summary: 'Reject a deadline extension or costlier selection (reason mandatory for costlier)',
  })
  reject(@UuidParam() id: string, @Body() dto: ApprovalDecisionDto, @CurrentUser() user: AuthUser) {
    return this.svc.reject(id, dto, user);
  }

  @Post(':id/release-claim')
  @HttpCode(200)
  @Authenticated() // access.approvals (administrator, MD, Director) is checked in the service
  @ApiOperation({
    summary:
      'Release a change request that has been claimed for more than 10 minutes without being applied (reason mandatory, audited)',
  })
  releaseClaim(
    @UuidParam() id: string,
    @Body() dto: ReleaseClaimDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.releaseClaim(id, dto, user);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Authenticated()
  @ApiOperation({ summary: 'Withdraw my own open request' })
  cancel(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.cancel(id, user);
  }
}
