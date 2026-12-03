import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { FinderContactDto, VendorFinderQueryDto } from './dto/finder.dto';
import { VendorFinderService } from './vendor-finder.service';

@ApiTags('vendor-finder')
@ApiBearerAuth()
@Controller('analytics/vendor-finder')
export class VendorFinderController {
  constructor(private readonly svc: VendorFinderService) {}

  @Get()
  @RequirePermissions('finder.view')
  @ApiOperation({
    summary:
      'Past vendors for a route and vehicle type, ranked: lowest / average / last rate, trips, last trip date, quotes given and won, score. Rate columns need rates.view, phone needs finder.contact, blacklisted vendors are left out',
  })
  search(@Query() q: VendorFinderQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.search(user, q);
  }

  @Post(':vendorId/contact')
  @HttpCode(200)
  @RequirePermissions('finder.contact')
  @ApiOperation({ summary: 'Record a call / WhatsApp tap (audited) and return the number to use' })
  contact(
    @UuidParam('vendorId') vendorId: string,
    @Body() dto: FinderContactDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.contact(user, vendorId, dto);
  }
}
