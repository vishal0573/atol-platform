import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import {
  CloseScopeRequestDto,
  CreateScopeRequestDto,
  ScopeRequestQueryDto,
  ToggleFlagDto,
} from './dto/feature-flags.dto';
import { FeatureFlagsService } from './feature-flags.service';
import { ScopeRequestsService } from './scope-requests.service';

@ApiTags('config')
@ApiBearerAuth()
@Controller('feature-flags')
export class FeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  @RequirePermissions('config.flags')
  @ApiOperation({
    summary: 'Feature flags with state, phase and whether they are locked (not licensed)',
  })
  list() {
    return this.flags.list();
  }

  @Patch(':id')
  @RequirePermissions('config.flags')
  @ApiOperation({
    summary:
      'Switch a flag on or off (audited with old and new value; FLAG_NOT_LICENSED for a Phase 2 or 3 flag that is not licensed)',
  })
  toggle(@CurrentUser() actor: AuthUser, @Param('id') id: string, @Body() dto: ToggleFlagDto) {
    return this.flags.toggle(actor, id, dto.enabled, dto.reason);
  }
}

/** New scope outside the signed agreement. Not the approval-gated `/change-requests`. */
@ApiTags('config')
@ApiBearerAuth()
@Controller('scope-requests')
export class ScopeRequestsController {
  constructor(private readonly requests: ScopeRequestsService) {}

  @Get()
  @RequirePermissions('config.flags')
  @ApiOperation({ summary: 'Scope requests, newest first' })
  list(@Query() q: ScopeRequestQueryDto) {
    return this.requests.list(q);
  }

  @Get('export')
  @RequirePermissions('config.flags')
  @ApiOperation({ summary: 'Excel of the scope requests for the project team (audited as EXPORT)' })
  async export(
    @Query() q: ScopeRequestQueryDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.requests.export(q, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${out.filename}"`,
      'X-Export-Rows': String(out.rows),
      'Access-Control-Expose-Headers': 'Content-Disposition, X-Export-Rows',
    });
    return new StreamableFile(out.buffer);
  }

  @Post()
  @RequirePermissions('config.flags')
  @ApiOperation({ summary: 'Raise a scope request (description, requester and date are stored)' })
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateScopeRequestDto) {
    return this.requests.create(actor, dto);
  }

  @Post(':id/close')
  @HttpCode(200)
  @RequirePermissions('config.flags')
  @ApiOperation({ summary: 'Close a scope request with a note (never deleted)' })
  close(
    @CurrentUser() actor: AuthUser,
    @UuidParam('id') id: string,
    @Body() dto: CloseScopeRequestDto,
  ) {
    return this.requests.close(actor, id, dto.note);
  }
}
