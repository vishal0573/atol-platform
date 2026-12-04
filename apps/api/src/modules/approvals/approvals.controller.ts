import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import { ApprovalListQueryDto } from './approvals.dto';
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
}
