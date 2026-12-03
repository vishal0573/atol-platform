import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { MessagingModule } from '../messaging/messaging.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';

/** M23 announcements EN/HI with read receipts for staff and partners (ATOL-614). */
@Module({
  imports: [FilesModule, MessagingModule, NotificationsModule, RequirementsModule],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
