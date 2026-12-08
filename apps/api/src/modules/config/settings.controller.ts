import { Body, Controller, Delete, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
} from '../../common/decorators/auth.decorators';
import { SettingTargetQueryDto, UpdateSettingDto } from './dto/settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('config')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequirePermissions('config.manage')
  @ApiOperation({
    summary: 'All known settings with effective global value, default and override flag',
  })
  list() {
    return this.settings.list();
  }

  @Get(':key')
  @RequirePermissions('config.manage')
  @ApiOperation({ summary: 'One setting (effective value and its source)' })
  get(@Param('key') key: string, @Query() target: SettingTargetQueryDto) {
    return this.settings.getOne(key, target);
  }

  @Patch(':key')
  @RequirePermissions('config.manage')
  @CoveredByChangeKind('SETTING')
  @ApiOperation({ summary: 'Change a setting (validated, audited, cache refreshed)' })
  update(@CurrentUser() actor: AuthUser, @Param('key') key: string, @Body() dto: UpdateSettingDto) {
    return this.settings.set(
      actor,
      key,
      dto.value,
      { scope: dto.scope, scopeId: dto.scopeId },
      dto.reason,
    );
  }

  @Delete(':key')
  @RequirePermissions('config.manage')
  @CoveredByChangeKind('SETTING_RESET')
  @ApiOperation({ summary: 'Remove an override (falls back to the next layer or the default)' })
  reset(
    @CurrentUser() actor: AuthUser,
    @Param('key') key: string,
    @Query() target: SettingTargetQueryDto,
  ) {
    return this.settings.reset(actor, key, target);
  }
}
