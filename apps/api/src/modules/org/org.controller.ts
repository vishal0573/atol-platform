import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { DelegationsService } from './delegations.service';
import {
  AddWorkingMinutesQueryDto,
  BranchListQueryDto,
  CalendarQueryDto,
  CreateBranchDto,
  CreateDelegationDto,
  CreateDesignationDto,
  CreateEmployeeDto,
  CreateHolidayDto,
  CreateRegionDto,
  CreateZoneDto,
  DeactivateEmployeeDto,
  DesignationListQueryDto,
  EmployeeListQueryDto,
  HolidayListQueryDto,
  ListQueryDto,
  OrgTreeQueryDto,
  PutCoverageDto,
  PutEmployeeBranchesDto,
  PutVerticalLevelsDto,
  PutWorkingHoursDto,
  RegionListQueryDto,
  ReportingTreeQueryDto,
  UpdateBranchDto,
  UpdateDesignationDto,
  UpdateEmployeeDto,
  UpdateLevelDto,
  UpdateRegionDto,
  UpdateZoneDto,
  VerticalLevelQueryDto,
} from './dto/org.dto';
import { EmployeesService } from './employees.service';
import { LevelsService } from './levels.service';
import { OrgStructureService } from './org-structure.service';
import { OrgTreeService } from './org-tree.service';
import { WorkingCalendarService } from './working-calendar.service';

@ApiTags('org')
@ApiBearerAuth()
@Controller('zones')
export class ZonesController {
  constructor(private readonly svc: OrgStructureService) {}

  @Get()
  @RequirePermissions('org.view')
  list(@Query() q: ListQueryDto) {
    return this.svc.listZones(q);
  }

  @Post()
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  create(@Body() dto: CreateZoneDto, @CurrentUser() user: AuthUser) {
    return this.svc.createZone(dto, user);
  }

  @Get(':id')
  @RequirePermissions('org.view')
  get(@UuidParam() id: string) {
    return this.svc.getZone(id);
  }

  @Patch(':id')
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  @ApiOperation({
    summary: 'Edit a zone; PATCH isActive=false deactivates (blocked while it has active regions)',
  })
  update(@UuidParam() id: string, @Body() dto: UpdateZoneDto) {
    return this.svc.updateZone(id, dto);
  }
}

@ApiTags('org')
@ApiBearerAuth()
@Controller('regions')
export class RegionsController {
  constructor(private readonly svc: OrgStructureService) {}

  @Get()
  @RequirePermissions('org.view')
  list(@Query() q: RegionListQueryDto) {
    return this.svc.listRegions(q);
  }

  @Post()
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  create(@Body() dto: CreateRegionDto, @CurrentUser() user: AuthUser) {
    return this.svc.createRegion(dto, user);
  }

  @Get(':id')
  @RequirePermissions('org.view')
  get(@UuidParam() id: string) {
    return this.svc.getRegion(id);
  }

  @Patch(':id')
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  @ApiOperation({ summary: 'Edit/move a region (its branches follow the new zone) or deactivate' })
  update(@UuidParam() id: string, @Body() dto: UpdateRegionDto) {
    return this.svc.updateRegion(id, dto);
  }
}

@ApiTags('org')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(
    private readonly svc: OrgStructureService,
    private readonly calendar: WorkingCalendarService,
  ) {}

  @Get()
  @RequirePermissions('org.view')
  list(@Query() q: BranchListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.listBranches(q, user);
  }

  @Post()
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  create(@Body() dto: CreateBranchDto, @CurrentUser() user: AuthUser) {
    return this.svc.createBranch(dto, user);
  }

  @Get(':id')
  @RequirePermissions('org.view')
  @ApiOperation({ summary: 'Branch detail with working hours and coverage' })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.getBranch(id, user);
  }

  @Patch(':id')
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  @ApiOperation({
    summary: 'Edit a branch; isActive=false is blocked while it has active employees',
  })
  update(@UuidParam() id: string, @Body() dto: UpdateBranchDto, @CurrentUser() user: AuthUser) {
    return this.svc.updateBranch(id, dto, user);
  }

  @Get(':id/working-hours')
  @RequirePermissions('org.view')
  hours(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.getWorkingHours(id, user);
  }

  @Put(':id/working-hours')
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  putHours(
    @UuidParam() id: string,
    @Body() dto: PutWorkingHoursDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.putWorkingHours(id, dto, user);
  }

  @Get(':id/coverage')
  @RequirePermissions('org.view')
  coverage(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.getCoverage(id, user);
  }

  @Put(':id/coverage')
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  putCoverage(@UuidParam() id: string, @Body() dto: PutCoverageDto, @CurrentUser() user: AuthUser) {
    return this.svc.putCoverage(id, dto, user);
  }

  @Get(':id/calendar/is-working')
  @RequirePermissions('org.view')
  @ApiOperation({
    summary: 'Is the branch in working time at `at`? (hours minus holidays, Asia/Kolkata)',
  })
  isWorking(@UuidParam() id: string, @Query() q: CalendarQueryDto, @CurrentUser() user: AuthUser) {
    return this.calendar.isWorking(id, user, q.at, q.mode);
  }

  @Get(':id/calendar/add-working-minutes')
  @RequirePermissions('org.view')
  @ApiOperation({ summary: 'Add N working minutes to an instant using the branch calendar' })
  addMinutes(
    @UuidParam() id: string,
    @Query() q: AddWorkingMinutesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.calendar.addMinutes(id, user, q.from, q.minutes, q.mode);
  }
}

@ApiTags('org')
@ApiBearerAuth()
@Controller('holidays')
export class HolidaysController {
  constructor(private readonly svc: OrgStructureService) {}

  @Get()
  @RequirePermissions('org.view')
  list(@Query() q: HolidayListQueryDto) {
    return this.svc.listHolidays(q);
  }

  @Post()
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  create(@Body() dto: CreateHolidayDto, @CurrentUser() user: AuthUser) {
    return this.svc.createHoliday(dto, user);
  }

  @Delete(':id')
  @RequirePermissions('org.manage')
  @CoveredByChangeKind('ORG_STRUCTURE')
  @HttpCode(204)
  @ApiOperation({ summary: 'Deactivates the holiday (history is kept)' })
  async remove(@UuidParam() id: string): Promise<void> {
    await this.svc.deactivateHoliday(id);
  }
}

@ApiTags('org')
@ApiBearerAuth()
@Controller()
export class LevelsController {
  constructor(private readonly svc: LevelsService) {}

  @Get('verticals')
  @RequirePermissions('org.view')
  verticals() {
    return this.svc.listVerticals();
  }

  @Get('levels')
  @RequirePermissions('org.view')
  levels() {
    return this.svc.listLevels();
  }

  @Patch('levels/:id')
  @RequirePermissions('org.levels')
  @CoveredByChangeKind('ORG_LEVELS')
  @ApiOperation({ summary: 'Rename a level (levels are never deleted)' })
  rename(@UuidParam() id: string, @Body() dto: UpdateLevelDto) {
    return this.svc.renameLevel(id, dto);
  }

  @Get('vertical-levels')
  @RequirePermissions('org.view')
  verticalLevels(@Query() q: VerticalLevelQueryDto) {
    return this.svc.listVerticalLevels(q.verticalId);
  }

  @Put('vertical-levels')
  @RequirePermissions('org.levels')
  @CoveredByChangeKind('ORG_LEVELS')
  @ApiOperation({ summary: 'Switch levels on/off per vertical (R-43); levels 1-2 stay on' })
  putVerticalLevels(@Body() dto: PutVerticalLevelsDto, @CurrentUser() user: AuthUser) {
    return this.svc.putVerticalLevels(dto, user);
  }

  @Get('designations')
  @RequirePermissions('org.view')
  designations(@Query() q: DesignationListQueryDto) {
    return this.svc.listDesignations(q);
  }

  @Post('designations')
  @RequirePermissions('org.levels')
  @CoveredByChangeKind('ORG_LEVELS')
  createDesignation(@Body() dto: CreateDesignationDto, @CurrentUser() user: AuthUser) {
    return this.svc.createDesignation(dto, user);
  }

  @Get('designations/:id')
  @RequirePermissions('org.view')
  designation(@UuidParam() id: string) {
    return this.svc.getDesignation(id);
  }

  @Patch('designations/:id')
  @RequirePermissions('org.levels')
  @CoveredByChangeKind('ORG_LEVELS')
  @ApiOperation({ summary: 'Edit/remap/deactivate; remapping with employees needs confirm=true' })
  updateDesignation(@UuidParam() id: string, @Body() dto: UpdateDesignationDto) {
    return this.svc.updateDesignation(id, dto);
  }
}

@ApiTags('org')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly svc: EmployeesService,
    private readonly delegations: DelegationsService,
  ) {}

  @Get()
  @RequirePermissions('org.view')
  list(@Query() q: EmployeeListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('employees.manage')
  @CoveredByChangeKind('EMPLOYEES')
  create(@Body() dto: CreateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get(':id')
  @RequirePermissions('org.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('employees.manage')
  @CoveredByChangeKind('EMPLOYEES')
  update(@UuidParam() id: string, @Body() dto: UpdateEmployeeDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }

  @Post(':id/deactivate')
  @RequirePermissions('employees.manage')
  @CoveredByChangeKind('EMPLOYEES')
  @HttpCode(200)
  deactivate(
    @UuidParam() id: string,
    @Body() dto: DeactivateEmployeeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.deactivate(id, dto, user);
  }

  @Put(':id/branches')
  @RequirePermissions('employees.manage')
  @CoveredByChangeKind('EMPLOYEES')
  putBranches(
    @UuidParam() id: string,
    @Body() dto: PutEmployeeBranchesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.putBranches(id, dto, user);
  }

  // Delegations: employees.manage, employees.delegate (branch leads) or the person themself; checked in the service.
  @Get(':id/delegations')
  @Authenticated()
  listDelegations(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.delegations.list(id, user);
  }

  @Post(':id/delegations')
  @Authenticated()
  createDelegation(
    @UuidParam() id: string,
    @Body() dto: CreateDelegationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.delegations.create(id, dto, user);
  }

  @Delete(':id/delegations/:delegationId')
  @Authenticated()
  @HttpCode(204)
  async endDelegation(
    @UuidParam() id: string,
    @UuidParam('delegationId') delegationId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.delegations.end(id, delegationId, user);
  }
}

@ApiTags('org')
@ApiBearerAuth()
@Controller('org')
export class OrgController {
  constructor(private readonly tree: OrgTreeService) {}

  @Get('tree')
  @RequirePermissions('org.view')
  @ApiOperation({
    summary: 'Zone > region > branch (> people) tree with vacancy markers; scope-limited',
  })
  getTree(@Query() q: OrgTreeQueryDto, @CurrentUser() user: AuthUser) {
    return this.tree.tree(user, !!q.includeEmployees);
  }

  @Get('reporting-tree')
  @RequirePermissions('org.view')
  @ApiOperation({ summary: 'Org chart following reporting lines (manager > reports)' })
  reporting(@Query() q: ReportingTreeQueryDto, @CurrentUser() user: AuthUser) {
    return this.tree.reportingTree(user, q.rootId, q.depth ?? 9);
  }

  @Get('escalation-chain/:employeeId')
  @RequirePermissions('org.view')
  @ApiOperation({ summary: 'Resolved escalation chain with skipped (off/vacant) levels' })
  chain(@UuidParam('employeeId') employeeId: string, @CurrentUser() user: AuthUser) {
    return this.tree.resolveChainFor(employeeId, user);
  }

  @Get('branches/:branchId/escalation-chain')
  @RequirePermissions('org.view')
  @ApiOperation({ summary: 'Escalation chain preview for a branch (starts at its Branch Manager)' })
  branchChain(@UuidParam('branchId') branchId: string, @CurrentUser() user: AuthUser) {
    return this.tree.resolveBranchChain(branchId, user);
  }
}
