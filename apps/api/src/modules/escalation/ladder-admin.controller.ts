import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
} from '../../common/decorators/auth.decorators';
import { LadderAdminService } from './ladder-admin.service';
import { LadderChainQueryDto, SaveLadderDto } from './ladder.dto';

@ApiTags('config')
@ApiBearerAuth()
@Controller('escalation-ladder')
export class LadderAdminController {
  constructor(private readonly ladder: LadderAdminService) {}

  @Get()
  @RequirePermissions('config.manage')
  @ApiOperation({
    summary: 'The escalation ladder (steps, offsets, recipients, channels) and lookups',
  })
  get() {
    return this.ladder.get();
  }

  @Put()
  @RequirePermissions('config.manage')
  @CoveredByChangeKind('ESCALATION_LADDER')
  @ApiOperation({
    summary: 'Save the ladder (out-of-order offsets are rejected; audited; raises the version)',
  })
  save(@CurrentUser() actor: AuthUser, @Body() dto: SaveLadderDto) {
    return this.ladder.save(actor, dto.config, dto.expectedVersion, dto.reason);
  }

  @Get('chain')
  @RequirePermissions('config.manage')
  @ApiOperation({ summary: 'Escalation chain names of one branch, from the reporting lines' })
  chain(@Query() q: LadderChainQueryDto, @CurrentUser() user: AuthUser) {
    return this.ladder.chain(q.branchId, user);
  }
}
