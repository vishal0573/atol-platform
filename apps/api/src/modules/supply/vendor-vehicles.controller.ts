import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, VendorOnly } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import { SetVehicleAvailabilityDto, VendorVehicleListQueryDto } from './dto/vendor-vehicles.dto';
import { VendorVehiclesService } from './vendor-vehicles.service';

/** Partner app "My vehicles" (US-M21-04): a vendor reads and changes only the vehicles it owns. */
@ApiTags('vendor-vehicles')
@ApiBearerAuth()
@VendorOnly()
@Controller('vendor/vehicles')
export class VendorVehiclesController {
  constructor(private readonly svc: VendorVehiclesService) {}

  @Get()
  @ApiOperation({ summary: 'My vehicles with the availability I last declared' })
  list(@Query() q: VendorVehicleListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post(':id/availability')
  @HttpCode(200)
  @IdempotencyRequired()
  @ApiOperation({
    summary:
      'Mark my vehicle free from a date at a PIN, or not available; blacklisted vehicles cannot be marked free; audited',
  })
  setAvailability(
    @UuidParam() id: string,
    @Body() dto: SetVehicleAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.setAvailability(id, dto, user);
  }
}
