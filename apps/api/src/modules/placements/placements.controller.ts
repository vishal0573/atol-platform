import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  VendorOnly,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import {
  AddRecipientsDto,
  RecipientListQueryDto,
  VersionedDto,
} from '../enquiries/dto/enquiries.dto';
import { parseIfMatch } from '../requirements/guards';
import { AllocationsService } from './allocations.service';
import {
  AllocateDto,
  BackOutDto,
  CancelPlacementDto,
  CompletePlacementDto,
  ConfirmAllocationDto,
  CreatePlacementDto,
  ExtendPlacementDto,
  FailPlacementDto,
  PlacementListQueryDto,
  PostPlacementDto,
  UpdateAllocationDto,
  UpdatePlacementDto,
  VendorLineDetailsDto,
  VendorRequirementListQueryDto,
} from './dto/placements.dto';
import { PlacementsService } from './placements.service';
import { VendorRequirementsService } from './vendor-requirements.service';

@ApiTags('placements')
@ApiBearerAuth()
@Controller('placements')
export class PlacementsController {
  constructor(
    private readonly svc: PlacementsService,
    private readonly lines: AllocationsService,
  ) {}

  @Get()
  @RequirePermissions('placements.view')
  @ApiOperation({
    summary:
      'List placements in the caller data scope (filters: status, branchId, ownerId, clientId, routeId, from, to, q, mine, overdue)',
  })
  list(@Query() q: PlacementListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('placements.create')
  @IdempotencyRequired()
  @ApiOperation({ summary: 'Create a placement (DRAFT); postNow also posts it' })
  create(@Body() dto: CreatePlacementDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get('by-number/:number')
  @RequirePermissions('placements.view')
  byNumber(@Param('number') number: string, @CurrentUser() user: AuthUser) {
    return this.svc.getByNumber(number, user);
  }

  @Get(':id')
  @RequirePermissions('placements.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('placements.create')
  @ApiOperation({ summary: 'Edit (If-Match or body.version); recipients are informed once posted' })
  update(
    @UuidParam() id: string,
    @Body() dto: UpdatePlacementDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.update(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/post')
  @HttpCode(200)
  @RequirePermissions('placements.create')
  @ApiOperation({
    summary: 'Post (freezes recipients, starts clocks). ?dryRun=true only previews the recipients',
  })
  post(
    @UuidParam() id: string,
    @Body() dto: PostPlacementDto,
    @CurrentUser() user: AuthUser,
    @Query('dryRun') dryRun?: string,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.post(id, dto, user, dryRun === 'true', parseIfMatch(ifMatch));
  }

  @Get(':id/recipients')
  @RequirePermissions('placements.view')
  @ApiOperation({
    summary:
      'Before posting: computed preview (exclude=keys); after: stored recipients with delivery/contact status',
  })
  recipients(
    @UuidParam() id: string,
    @Query() q: RecipientListQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.recipients(id, user, q.exclude);
  }

  @Post(':id/recipients')
  @HttpCode(200)
  @RequirePermissions('placements.create', 'supply.edit_recipients')
  addRecipients(
    @UuidParam() id: string,
    @Body() dto: AddRecipientsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.addRecipients(id, dto.vendorIds, user);
  }

  @Delete(':id/recipients/:recipientId')
  @RequirePermissions('placements.create', 'supply.edit_recipients')
  removeRecipient(
    @UuidParam() id: string,
    @UuidParam('recipientId') recipientId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.removeRecipient(id, recipientId, user);
  }

  @Get(':id/allocations')
  @RequirePermissions('placements.view')
  allocations(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.lines.list(id, user);
  }

  @Post(':id/allocations')
  @RequirePermissions('placements.allocate')
  @IdempotencyRequired()
  @ApiOperation({
    summary: 'Select vendor(s) or allocate own fleet. qty creates one SELECTED line per vehicle',
  })
  allocate(@UuidParam() id: string, @Body() dto: AllocateDto, @CurrentUser() user: AuthUser) {
    return this.lines.allocate(id, dto, user);
  }

  @Patch(':id/allocations/:lineNo')
  @RequirePermissions('placements.allocate')
  updateLine(
    @UuidParam() id: string,
    @Param('lineNo', ParseIntPipe) lineNo: number,
    @Body() dto: UpdateAllocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lines.updateLine(id, lineNo, dto, user);
  }

  @Post(':id/allocations/:lineNo/confirm')
  @HttpCode(200)
  @RequirePermissions('placements.confirm')
  @IdempotencyRequired()
  confirmLine(
    @UuidParam() id: string,
    @Param('lineNo', ParseIntPipe) lineNo: number,
    @Body() dto: ConfirmAllocationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lines.confirm(id, lineNo, dto, user);
  }

  @Post(':id/allocations/:lineNo/back-out')
  @HttpCode(200)
  @RequirePermissions('placements.allocate')
  backOut(
    @UuidParam() id: string,
    @Param('lineNo', ParseIntPipe) lineNo: number,
    @Body() dto: BackOutDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lines.backOut(id, lineNo, dto, user);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermissions('placements.confirm')
  @IdempotencyRequired()
  @ApiOperation({
    summary:
      'Confirm every SELECTED line atomically (all need vehicle and driver when the rule is on)',
  })
  confirmAll(@UuidParam() id: string, @Body() dto: VersionedDto, @CurrentUser() user: AuthUser) {
    return this.lines.confirmAll(id, user, dto.version);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @RequirePermissions('placements.confirm')
  complete(
    @UuidParam() id: string,
    @Body() dto: CompletePlacementDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.complete(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/fail')
  @HttpCode(200)
  @RequirePermissions('placements.fail')
  fail(
    @UuidParam() id: string,
    @Body() dto: FailPlacementDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.fail(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('placements.fail')
  cancel(
    @UuidParam() id: string,
    @Body() dto: CancelPlacementDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.cancel(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/extend-deadline')
  @HttpCode(200)
  @RequirePermissions('placements.create')
  extend(
    @UuidParam() id: string,
    @Body() dto: ExtendPlacementDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.extend(id, dto, user, parseIfMatch(ifMatch));
  }

  @Get(':id/timeline')
  @RequirePermissions('placements.view')
  timeline(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.timeline(id, user);
  }
}

/** Partner app (ATOL-319): what was sent to the calling vendor. Ownership is enforced in the service. */
@ApiTags('vendor-requirements')
@ApiBearerAuth()
@VendorOnly()
@Controller('vendor/requirements')
export class VendorRequirementsController {
  constructor(
    private readonly svc: VendorRequirementsService,
    private readonly lines: AllocationsService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Requirements sent to me (kind=ENQUIRY|PLACEMENT, open=true), Hindi/English by profile language',
  })
  list(@Query() q: VendorRequirementListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Get(':kind/:id')
  detail(@Param('kind') kind: string, @UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.detail(kind === 'enquiry' ? 'enquiry' : 'placement', id, user);
  }

  @Patch('placement/:id/allocations/:lineNo')
  @ApiOperation({ summary: 'Enter vehicle and driver on my SELECTED line (details received)' })
  details(
    @UuidParam() id: string,
    @Param('lineNo', ParseIntPipe) lineNo: number,
    @Body() dto: VendorLineDetailsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lines.vendorDetails(user.vendorId as string, id, lineNo, dto);
  }

  @Post('placement/:id/allocations/:lineNo/decline')
  @HttpCode(200)
  decline(
    @UuidParam() id: string,
    @Param('lineNo', ParseIntPipe) lineNo: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.lines.vendorDecline(user.vendorId as string, id, lineNo);
  }
}
