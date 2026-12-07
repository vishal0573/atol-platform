import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import {
  CreateDriverDto,
  CreateVehicleDto,
  CreateVendorDto,
  DriverListQueryDto,
  FleetBoardQueryDto,
  MatchPreviewQueryDto,
  PutVendorOwnersDto,
  PutVendorRoutesDto,
  SetFleetStatusDto,
  UpdateDriverDto,
  UpdateVehicleDto,
  UpdateVendorContactDto,
  UpdateVendorDto,
  VehicleListQueryDto,
  VendorActionDto,
  VendorContactInputDto,
  VendorListQueryDto,
} from './dto/supply.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MatchingService } from './matching/matching.service';
import type { MatchRecipient } from './matching/matching.types';
import { DriversService, OwnFleetService, VehiclesService } from './vehicles.service';
import { VendorsService } from './vendors.service';

@ApiTags('vendors')
@ApiBearerAuth()
@Controller('vendors')
export class VendorsController {
  constructor(private readonly svc: VendorsService) {}

  @Get()
  @RequirePermissions('vendors.view')
  list(@Query() q: VendorListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('vendors.create')
  @ApiOperation({
    summary:
      'Create a vendor with contacts; PENDING_APPROVAL (ACTIVE when an administrator creates it)',
  })
  create(@Body() dto: CreateVendorDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get(':id')
  @RequirePermissions('vendors.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('vendors.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateVendorDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermissions('vendors.approve')
  approve(@UuidParam() id: string, @Body() dto: VendorActionDto, @CurrentUser() user: AuthUser) {
    return this.svc.transition(id, 'approve', dto, user);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermissions('vendors.approve')
  reject(@UuidParam() id: string, @Body() dto: VendorActionDto, @CurrentUser() user: AuthUser) {
    return this.svc.transition(id, 'reject', dto, user);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @RequirePermissions('vendors.approve')
  suspend(@UuidParam() id: string, @Body() dto: VendorActionDto, @CurrentUser() user: AuthUser) {
    return this.svc.transition(id, 'suspend', dto, user);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  @RequirePermissions('vendors.approve')
  reactivate(@UuidParam() id: string, @Body() dto: VendorActionDto, @CurrentUser() user: AuthUser) {
    return this.svc.transition(id, 'reactivate', dto, user);
  }

  @Get(':id/contacts')
  @RequirePermissions('vendors.view')
  contacts(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.listContacts(id, user);
  }

  @Post(':id/contacts')
  @RequirePermissions('vendors.manage')
  addContact(
    @UuidParam() id: string,
    @Body() dto: VendorContactInputDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.addContact(id, dto, user);
  }

  @Patch(':id/contacts/:contactId')
  @RequirePermissions('vendors.manage')
  updateContact(
    @UuidParam() id: string,
    @UuidParam('contactId') contactId: string,
    @Body() dto: UpdateVendorContactDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.updateContact(id, contactId, dto, user);
  }

  @Delete(':id/contacts/:contactId')
  @HttpCode(204)
  @RequirePermissions('vendors.manage')
  @ApiOperation({ summary: 'Soft-deactivate a contact (never a hard delete)' })
  async removeContact(
    @UuidParam() id: string,
    @UuidParam('contactId') contactId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.svc.removeContact(id, contactId, user);
  }

  @Get(':id/routes')
  @RequirePermissions('vendors.view')
  routes(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.listRoutes(id, user);
  }

  @Put(':id/routes')
  @RequirePermissions('vendors.manage')
  @ApiOperation({ summary: 'Bulk replace route / region mapping; unknown routes are rejected' })
  putRoutes(
    @UuidParam() id: string,
    @Body() dto: PutVendorRoutesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.putRoutes(id, dto, user);
  }

  @Get(':id/owners')
  @RequirePermissions('vendors.view')
  owners(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.listOwners(id, user);
  }

  @Put(':id/owners')
  @RequirePermissions('vendors.manage')
  @ApiOperation({ summary: 'Replace the owners linked to a broker (owner_broker_links)' })
  putOwners(
    @UuidParam() id: string,
    @Body() dto: PutVendorOwnersDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.putOwners(id, dto, user);
  }
}

@ApiTags('vehicles')
@ApiBearerAuth()
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly svc: VehiclesService) {}

  @Get()
  @RequirePermissions('vendors.view')
  list(@Query() q: VehicleListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('vendors.create')
  create(@Body() dto: CreateVehicleDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get(':id')
  @RequirePermissions('vendors.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('vendors.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateVehicleDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }

  @Post(':id/verify')
  @HttpCode(200)
  @RequirePermissions('vendors.manage')
  @ApiOperation({
    summary:
      'Confirm a vehicle a partner added (D-93); verifying a verified vehicle changes nothing; audited',
  })
  verify(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.verify(id, user);
  }
}

@ApiTags('drivers')
@ApiBearerAuth()
@Controller('drivers')
export class DriversController {
  constructor(private readonly svc: DriversService) {}

  @Get()
  @RequirePermissions('vendors.view')
  list(@Query() q: DriverListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('vendors.create')
  create(@Body() dto: CreateDriverDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get(':id')
  @RequirePermissions('vendors.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('vendors.manage')
  update(@UuidParam() id: string, @Body() dto: UpdateDriverDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }
}

@ApiTags('fleet')
@ApiBearerAuth()
@Controller('fleet/own')
export class OwnFleetController {
  constructor(private readonly svc: OwnFleetService) {}

  @Get()
  @RequirePermissions('ownfleet.update')
  @ApiOperation({ summary: 'Own-fleet board: effective status now, stale flag, upcoming windows' })
  board(@Query() q: FleetBoardQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.board(q, user);
  }

  @Get(':vehicleId/history')
  @RequirePermissions('ownfleet.update')
  history(@UuidParam('vehicleId') id: string, @CurrentUser() user: AuthUser) {
    return this.svc.history(id, user);
  }

  @Post(':vehicleId/status')
  @HttpCode(200)
  @RequirePermissions('ownfleet.update')
  @ApiOperation({ summary: 'Record an availability window (fromAt/toAt optional); audited' })
  setStatus(
    @UuidParam('vehicleId') id: string,
    @Body() dto: SetFleetStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.setStatus(id, dto, user);
  }
}

@ApiTags('matching')
@ApiBearerAuth()
@Controller('matching')
export class MatchingController {
  constructor(
    private readonly matching: MatchingService,
    private readonly prisma: PrismaService,
  ) {}

  /** Adds the vendor firm and vehicle registration to each recipient so clients never fetch them one by one. */
  private async named(list: MatchRecipient[]) {
    const vendorIds = [...new Set(list.map((r) => r.vendorId).filter((x): x is string => !!x))];
    const vehicleIds = [...new Set(list.map((r) => r.vehicleId).filter((x): x is string => !!x))];
    const [vendors, vehicles] = await Promise.all([
      vendorIds.length
        ? this.prisma.vendor.findMany({
            where: { id: { in: vendorIds } },
            select: { id: true, firm: true },
          })
        : [],
      vehicleIds.length
        ? this.prisma.vehicle.findMany({
            where: { id: { in: vehicleIds } },
            select: { id: true, regNo: true },
          })
        : [],
    ]);
    const firm = new Map(vendors.map((v) => [v.id, v.firm]));
    const reg = new Map(vehicles.map((v) => [v.id, v.regNo]));
    return list.map((r) => ({
      ...r,
      vendorName: r.vendorId ? (firm.get(r.vendorId) ?? null) : null,
      vehicleRegNo: r.vehicleId ? (reg.get(r.vehicleId) ?? null) : null,
    }));
  }

  @Get('preview')
  @RequirePermissions('supply.view_eligible_vendors')
  @ApiOperation({ summary: 'Dry-run the matching engine (recipient preview, no side effects)' })
  async preview(@Query() q: MatchPreviewQueryDto) {
    const res = await this.matching.matchDetailed({
      fromLocationId: q.fromLocationId,
      toLocationId: q.toLocationId,
      vehicleTypeId: q.vehicleTypeId,
      branchId: q.branchId,
      date: q.date ? new Date(q.date) : new Date(),
      approvedListOnly: q.approvedListOnly,
    });
    return {
      ...res,
      recipients: await this.named(res.recipients),
      notIncluded: await this.named(res.notIncluded),
    };
  }
}
