import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { SkipIdempotency } from '../../common/idempotency/idempotency.decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { ScopeService } from '../../common/scope/scope.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RegisterDeviceDto, SetUserActiveDto } from './dto/sessions.dto';
import { SessionsService } from './sessions.service';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me/devices')
export class MeDevicesController {
  constructor(private readonly sessions: SessionsService) {}

  @Get()
  @Authenticated()
  @ApiOperation({ summary: 'My signed-in devices with last seen time' })
  list(@CurrentUser() user: AuthUser) {
    return this.sessions.listDevices(user.id, user.deviceId);
  }

  // Declared before `:id` so "current" is never read as an id.
  @Put('current')
  @Authenticated()
  @HttpCode(204)
  @ApiOperation({ summary: 'Register push token, app version and label of this device' })
  async registerCurrent(
    @CurrentUser() user: AuthUser,
    @Body() dto: RegisterDeviceDto,
  ): Promise<void> {
    await this.sessions.registerCurrentDevice(user, dto);
  }

  @Delete(':id')
  @Authenticated()
  @HttpCode(204)
  @ApiOperation({ summary: 'Sign out one of my devices (remote logout)' })
  async revoke(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.sessions.revokeDevice(user, user.id, id, 'REMOTE_LOGOUT_SELF');
  }
}

/** Admin session management (doc 03 section 6.3). The target user must be inside the caller's data scope (404 otherwise). */
@ApiTags('access')
@ApiBearerAuth()
@Controller('users/:userId')
export class UserSessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly scope: ScopeService,
    private readonly prisma: PrismaService,
  ) {}

  private async requireTarget(actor: AuthUser, userId: string): Promise<void> {
    const where = await this.scope.scoped(actor, 'User', { id: userId });
    const found = await this.prisma.user.findFirst({ where, select: { id: true } });
    if (!found) throw new AppException('NOT_FOUND');
  }

  @Get('devices')
  @RequirePermissions('access.sessions')
  @ApiOperation({ summary: "A user's signed-in devices" })
  async devices(@CurrentUser() actor: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    await this.requireTarget(actor, userId);
    return this.sessions.listDevices(userId);
  }

  @Delete('devices/:deviceId')
  @RequirePermissions('access.sessions')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remote logout of one device' })
  async revokeDevice(
    @CurrentUser() actor: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ): Promise<void> {
    await this.requireTarget(actor, userId);
    await this.sessions.revokeDevice(actor, userId, deviceId, 'REMOTE_LOGOUT_ADMIN');
  }

  @Post('sessions/revoke')
  @RequirePermissions('access.sessions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke every session of a user' })
  async revokeAll(@CurrentUser() actor: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    await this.requireTarget(actor, userId);
    const devices = await this.sessions.revokeAllSessions(actor, userId, 'REMOTE_LOGOUT_ADMIN');
    return { revokedDevices: devices };
  }

  @Post('deactivate')
  @RequirePermissions('access.sessions')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Deactivate a login and sign it out everywhere (administrators; not the last administrator)',
  })
  async deactivate(
    @CurrentUser() actor: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetUserActiveDto,
  ) {
    await this.requireTarget(actor, userId);
    return this.sessions.setUserActive(actor, userId, false, dto.reason);
  }

  @Post('activate')
  @RequirePermissions('access.sessions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Activate a deactivated login (administrators)' })
  async activate(
    @CurrentUser() actor: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetUserActiveDto,
  ) {
    await this.requireTarget(actor, userId);
    return this.sessions.setUserActive(actor, userId, true, dto.reason);
  }

  @Post('reset-password')
  @RequirePermissions('access.sessions')
  @SkipIdempotency() // the response carries the temporary password: it must never be stored for replay
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Administrator reset: one-time temporary password for a staff login (shown once, change forced, all sessions ended)',
  })
  async resetPassword(
    @CurrentUser() actor: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    await this.requireTarget(actor, userId);
    return this.sessions.adminResetPassword(actor, userId);
  }
}
