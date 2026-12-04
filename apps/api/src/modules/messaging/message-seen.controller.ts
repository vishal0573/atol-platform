import { Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { PushFollowUpService } from './push-follow-up.service';

/** Called by the mobile apps when a push is opened or its item is viewed. Scoped to the caller's own pushes. */
@ApiTags('messages')
@ApiBearerAuth()
@Authenticated()
@Controller('messages')
export class MessageSeenController {
  constructor(private readonly followUp: PushFollowUpService) {}

  @Post(':id/seen')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Mark my push message as seen (status READ). Idempotent; stops the waiting WhatsApp follow-up. 404 for any message that is not my push',
  })
  async seen(@UuidParam() id: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.followUp.markSeen(user, id);
  }
}
