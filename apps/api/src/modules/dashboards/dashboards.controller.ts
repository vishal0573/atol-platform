import { Controller, Get, Param, ParseEnumPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { PeriodQueryDto } from '../analytics/dto/period.dto';
import { DASHBOARD_KINDS, DashboardKind, DashboardsService } from './dashboards.service';

class DashboardQueryDto extends PeriodQueryDto {
  @IsOptional() @IsUUID() branchId?: string;
}

const kindPipe = new ParseEnumPipe(Object.fromEntries(DASHBOARD_KINDS.map((k) => [k, k])), {
  exceptionFactory: () => new AppException('NOT_FOUND'),
});

@ApiTags('dashboards')
@ApiBearerAuth()
@Controller('dashboards')
export class DashboardsController {
  constructor(private readonly svc: DashboardsService) {}

  @Get()
  @RequirePermissions('dashboards.view')
  @ApiOperation({
    summary:
      "The caller's own role dashboard (tiles, funnels with targets, red items; drill params map to register filters)",
  })
  mine(@Query() q: DashboardQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.get(user, undefined, q);
  }

  @Get(':kind')
  @RequirePermissions('dashboards.view')
  @ApiOperation({
    summary: `A dashboard layout (${DASHBOARD_KINDS.join(', ')}); figures are always the caller's scope and widgets the caller may not see are absent`,
  })
  one(
    @Param('kind', kindPipe) kind: DashboardKind,
    @Query() q: DashboardQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.get(user, kind, q);
  }
}
