import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { ReturnVehiclesService } from './return-vehicles.service';

@ApiTags('placements')
@ApiBearerAuth()
@Controller('placements')
export class ReturnVehiclesController {
  constructor(private readonly svc: ReturnVehiclesService) {}

  @Get(':id/return-vehicles')
  @RequirePermissions('placements.allocate')
  @ApiOperation({
    summary:
      'Running vehicles expected at this placement origin around its loading date (return-load suggestions)',
  })
  list(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.list(id, user);
  }
}
