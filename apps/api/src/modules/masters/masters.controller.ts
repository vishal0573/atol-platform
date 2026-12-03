import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
  StaffOnly,
} from '../../common/decorators/auth.decorators';
import { PinParam } from '../../common/decorators/pin-param';
import { UuidParam } from '../../common/decorators/uuid-param';
import { ClientsService } from './clients.service';
import {
  ClientContactInputDto,
  ClientListQueryDto,
  CreateClientDto,
  CreateLocationDto,
  CreateReasonCodeDto,
  CreateRouteDto,
  CreateVehicleTypeDto,
  DistanceQueryDto,
  LocationListQueryDto,
  PinParamDto,
  PutStopsDto,
  ReasonCodeListQueryDto,
  ResolveRouteDto,
  RouteListQueryDto,
  UpdateClientContactDto,
  UpdateClientDto,
  UpdateLocationDto,
  UpdateReasonCodeDto,
  UpdateRouteDto,
  UpdateVehicleTypeDto,
  VehicleTypeListQueryDto,
} from './dto/masters.dto';
import { LocationsService } from './locations.service';
import { PincodesService } from './pincodes.service';
import { ReasonCodesService } from './reason-codes.service';
import { RoutesService } from './routes.service';
import { VehicleTypesService } from './vehicle-types.service';

@ApiTags('masters')
@ApiBearerAuth()
@Controller('locations')
export class LocationsController {
  constructor(private readonly svc: LocationsService) {}

  @Get()
  @RequirePermissions('masters.view')
  @ApiOperation({ summary: 'List or trigram-search locations (q matches name, aliases, PIN)' })
  list(@Query() q: LocationListQueryDto) {
    return this.svc.search(q);
  }

  @Get(':id')
  @RequirePermissions('masters.view')
  get(@UuidParam() id: string) {
    return this.svc.get(id);
  }

  @Post()
  @RequirePermissions('masters.manage')
  create(@Body() dto: CreateLocationDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('masters.manage')
  @ApiOperation({ summary: 'Edit, replace aliases, or deactivate (blocked while referenced)' })
  update(@UuidParam() id: string, @Body() dto: UpdateLocationDto) {
    return this.svc.update(id, dto);
  }
}

@ApiTags('masters')
@ApiBearerAuth()
@Controller()
export class PincodesController {
  constructor(private readonly svc: PincodesService) {}

  @Get('pincodes/:pin')
  @Authenticated()
  @ApiOperation({ summary: 'PIN -> city, district, state, offices (local table, cached)' })
  pin(@PinParam() p: PinParamDto) {
    return this.svc.lookup(p.pin);
  }

  @Get('geo/pin/:pin')
  @Authenticated()
  @ApiOperation({ summary: 'Alias of /pincodes/{pin}' })
  geoPin(@PinParam() p: PinParamDto) {
    return this.svc.lookup(p.pin);
  }
}

@ApiTags('masters')
@ApiBearerAuth()
@Controller('routes')
export class RoutesController {
  constructor(private readonly svc: RoutesService) {}

  @Get()
  @RequirePermissions('masters.view')
  list(@Query() q: RouteListQueryDto) {
    return this.svc.list(q);
  }

  @Post()
  @RequirePermissions('masters.manage')
  @ApiOperation({
    summary: 'Create a route; createReturn:true also creates and links the reverse route',
  })
  create(@Body() dto: CreateRouteDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Post('resolve')
  @StaffOnly()
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Find or create the route for origin + destination (masters.manage, enquiries.create or placements.create)',
  })
  resolve(@Body() dto: ResolveRouteDto, @CurrentUser() user: AuthUser) {
    return this.svc.resolve(dto, user);
  }

  @Get(':id')
  @RequirePermissions('masters.view')
  get(@UuidParam() id: string) {
    return this.svc.get(id);
  }

  @Patch(':id')
  @RequirePermissions('masters.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateRouteDto) {
    return this.svc.update(id, dto);
  }

  @Get(':id/distance')
  @RequirePermissions('masters.view')
  distance(@UuidParam() id: string, @Query() q: DistanceQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.distance(id, !!q.refresh, user);
  }

  @Get(':id/stops')
  @RequirePermissions('masters.view')
  stops(@UuidParam() id: string) {
    return this.svc.getStops(id);
  }

  @Put(':id/stops')
  @RequirePermissions('masters.manage')
  putStops(@UuidParam() id: string, @Body() dto: PutStopsDto, @CurrentUser() user: AuthUser) {
    return this.svc.putStops(id, dto, user);
  }
}

@ApiTags('masters')
@ApiBearerAuth()
@Controller('vehicle-types')
export class VehicleTypesController {
  constructor(private readonly svc: VehicleTypesService) {}

  @Get()
  @RequirePermissions('masters.view')
  list(@Query() q: VehicleTypeListQueryDto) {
    return this.svc.list(q);
  }

  @Get(':id')
  @RequirePermissions('masters.view')
  get(@UuidParam() id: string) {
    return this.svc.get(id);
  }

  @Post()
  @RequirePermissions('masters.manage')
  @ApiOperation({
    summary:
      'Create; near-duplicates ("32ft" vs "32 ft") return 409 SIMILAR_EXISTS unless confirmSimilar',
  })
  create(@Body() dto: CreateVehicleTypeDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('masters.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateVehicleTypeDto) {
    return this.svc.update(id, dto);
  }
}

@ApiTags('masters')
@ApiBearerAuth()
@Controller('reason-codes')
export class ReasonCodesController {
  constructor(private readonly svc: ReasonCodesService) {}

  @Get()
  @RequirePermissions('masters.view')
  list(@Query() q: ReasonCodeListQueryDto) {
    return this.svc.list(q);
  }

  @Post()
  @RequirePermissions('masters.manage')
  create(@Body() dto: CreateReasonCodeDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('masters.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateReasonCodeDto) {
    return this.svc.update(id, dto);
  }
}

@ApiTags('masters')
@ApiBearerAuth()
@Controller('clients')
export class ClientsController {
  constructor(private readonly svc: ClientsService) {}

  @Get()
  @RequirePermissions('clients.view')
  list(@Query() q: ClientListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('clients.manage')
  create(@Body() dto: CreateClientDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get(':id')
  @RequirePermissions('clients.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('clients.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateClientDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }

  @Get(':id/contacts')
  @RequirePermissions('clients.view')
  contacts(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.listContacts(id, user);
  }

  @Post(':id/contacts')
  @RequirePermissions('clients.manage')
  addContact(
    @UuidParam() id: string,
    @Body() dto: ClientContactInputDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.addContact(id, dto, user);
  }

  @Patch(':id/contacts/:contactId')
  @RequirePermissions('clients.manage')
  updateContact(
    @UuidParam() id: string,
    @UuidParam('contactId') contactId: string,
    @Body() dto: UpdateClientContactDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.updateContact(id, contactId, dto, user);
  }

  @Delete(':id/contacts/:contactId')
  @RequirePermissions('clients.manage')
  @HttpCode(204)
  async removeContact(
    @UuidParam() id: string,
    @UuidParam('contactId') contactId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.svc.removeContact(id, contactId, user);
  }
}
