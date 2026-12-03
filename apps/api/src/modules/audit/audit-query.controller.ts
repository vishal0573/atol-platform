import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { AuditQueryService } from './audit-query.service';
import { AuditQueryDto } from './dto/audit.dto';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditQueryController {
  constructor(private readonly svc: AuditQueryService) {}

  @Get()
  @RequirePermissions('audit.view')
  @ApiOperation({
    summary: 'Search the audit log (cursor feed, newest first, max 12 months per query)',
  })
  list(@Query() q: AuditQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Get(':id')
  @RequirePermissions('audit.view')
  @ApiOperation({
    summary: 'One entry with before/after and field diff; confidential values masked',
  })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }
}
