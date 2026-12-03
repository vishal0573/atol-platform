import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { NotificationListQueryDto, SetPreferencesDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

/** The signed-in user's own notification inbox (M16 US-M16-06). Every route is scoped to `user.id`; partners see their own too. */
@ApiTags('notifications')
@ApiBearerAuth()
@Authenticated()
@Controller('me')
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get('notifications')
  @ApiOperation({ summary: 'Cursor feed, newest first. ?unread=true, ?type=, ?q=' })
  list(@Query() q: NotificationListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(user, q);
  }

  @Get('notifications/unread-count')
  async unread(@CurrentUser() user: AuthUser) {
    return { unreadCount: await this.svc.unreadCount(user) };
  }

  @Post('notifications/read-all')
  @HttpCode(204)
  async readAll(@CurrentUser() user: AuthUser): Promise<void> {
    await this.svc.markAllRead(user);
  }

  @Post('notifications/:id/read')
  @HttpCode(204)
  async read(@UuidParam() id: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.svc.markRead(user, id);
  }

  @Post('notifications/:id/ack')
  @HttpCode(204)
  async ack(@UuidParam() id: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.svc.acknowledge(user, id);
  }

  @Get('notification-preferences')
  @ApiOperation({
    summary: 'Event types with mute state per channel; critical types are not mutable',
  })
  prefs(@CurrentUser() user: AuthUser) {
    return this.svc.preferences(user);
  }

  @Put('notification-preferences')
  @HttpCode(204)
  async setPrefs(@Body() dto: SetPreferencesDto, @CurrentUser() user: AuthUser): Promise<void> {
    await this.svc.setPreferences(user, dto.items);
  }
}
