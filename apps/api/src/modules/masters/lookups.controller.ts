import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, StaffOnly } from '../../common/decorators/auth.decorators';
import {
  LookupBranchQueryDto,
  LookupPageQueryDto,
  LookupReasonQueryDto,
  LookupRegionQueryDto,
  LookupRouteQueryDto,
  LookupVehicleTypeQueryDto,
} from './dto/lookups.dto';
import { LookupOptionQueryDto } from './dto/list-options.dto';
import { ListOptionsService } from './list-options.service';
import { LookupsService } from './lookups.service';

/** Picker data for every staff user, whatever their masters / org permissions (limited roles need selects too). */
@ApiTags('lookups')
@ApiBearerAuth()
@StaffOnly()
@Controller('lookups')
export class LookupsController {
  constructor(
    private readonly svc: LookupsService,
    private readonly options: ListOptionsService,
  ) {}

  @Get('branches')
  @ApiOperation({ summary: 'Branches in the caller scope: id, code, name' })
  branches(@Query() q: LookupBranchQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.branches(q, user);
  }

  @Get('regions')
  regions(@Query() q: LookupRegionQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.regions(q, user);
  }

  @Get('vehicle-types')
  vehicleTypes(@Query() q: LookupVehicleTypeQueryDto) {
    return this.svc.vehicleTypes(q);
  }

  @Get('locations')
  locations(@Query() q: LookupPageQueryDto) {
    return this.svc.locationsLookup(q);
  }

  @Get('routes')
  routes(@Query() q: LookupRouteQueryDto) {
    return this.svc.routes(q);
  }

  @Get('reason-codes')
  reasonCodes(@Query() q: LookupReasonQueryDto) {
    return this.svc.reasonCodes(q);
  }

  @Get('options')
  @ApiOperation({ summary: 'Active values of an option list, ordered: id, code, name, nameHi' })
  listOptions(@Query() q: LookupOptionQueryDto) {
    return this.options.lookupPage(q.listKey);
  }
}
