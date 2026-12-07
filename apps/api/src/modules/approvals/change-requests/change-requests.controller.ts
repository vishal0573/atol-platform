import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../../common/auth-user';
import { Authenticated, CurrentUser } from '../../../common/decorators/auth.decorators';
import { ChangeRequestService } from './change-requests.service';
import { SubmitChangeRequestDto } from './change-requests.dto';

@ApiTags('approvals')
@ApiBearerAuth()
@Controller('change-requests')
export class ChangeRequestsController {
  constructor(private readonly svc: ChangeRequestService) {}

  @Post()
  @HttpCode(201)
  @Authenticated() // the kind's "A"-cell permission is checked in the service
  @ApiOperation({
    summary:
      'Send an administrative change (role permissions, field groups, settings) for approval; applied only after another approver decides',
  })
  submit(@Body() dto: SubmitChangeRequestDto, @CurrentUser() user: AuthUser) {
    return this.svc.submit(dto, user);
  }

  @Get('kinds')
  @Authenticated()
  @ApiOperation({ summary: 'Kinds of change that can be sent for approval' })
  kinds() {
    return { data: this.svc.kinds() };
  }
}
