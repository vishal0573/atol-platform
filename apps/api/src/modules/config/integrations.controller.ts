import { SkipIdempotency } from '../../common/idempotency/idempotency.decorators';
import { Body, Controller, Get, Header, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  CoveredByChangeKind,
  OperationalAction,
  RequirePermissions,
  StaffOnly,
} from '../../common/decorators/auth.decorators';
import { IntegrationsAdminService } from './integrations-admin.service';
import {
  RevealIntegrationDto,
  SaveIntegrationDto,
  TestIntegrationDto,
} from './dto/integrations.dto';

/** Administration > Integrations (D-113, D-114): status, save, reveal and test. All need config.manage. */
@ApiTags('config')
@ApiBearerAuth()
@StaffOnly()
@Controller('admin/integrations')
export class IntegrationsController {
  constructor(private readonly svc: IntegrationsAdminService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('config.manage')
  @ApiOperation({
    summary:
      'Integrations: on/configured, each field with its source (admin or server) and secrets masked to the last 4 characters',
  })
  list() {
    return this.svc.list();
  }

  @Put(':key')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @RequirePermissions('config.manage')
  @CoveredByChangeKind('INTEGRATION_SETTINGS')
  @ApiOperation({
    summary:
      'Save values of one integration after re-entering the caller password (encrypted at rest, audited by field name); null clears a saved value',
  })
  save(@Param('key') key: string, @Body() dto: SaveIntegrationDto, @CurrentUser() user: AuthUser) {
    return this.svc.save(key, dto, user);
  }

  @Post(':key/reveal')
  @SkipIdempotency() // the response carries a secret: never stored for replay
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  @RequirePermissions('config.manage')
  @OperationalAction() // reads a value; changes no configuration
  @ApiOperation({
    summary:
      'Full secret values of one integration (or one field) after re-entering the caller password (audited, throttled)',
  })
  reveal(
    @Param('key') key: string,
    @Body() dto: RevealIntegrationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.reveal(key, dto, user);
  }

  @Post(':key/test')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequirePermissions('config.manage')
  @OperationalAction() // calls the provider; changes no configuration
  @ApiOperation({
    summary: 'Test the connection with the values in use; SMS and email send one test message',
  })
  test(@Param('key') key: string, @Body() dto: TestIntegrationDto, @CurrentUser() user: AuthUser) {
    return this.svc.test(key, dto, user);
  }
}
