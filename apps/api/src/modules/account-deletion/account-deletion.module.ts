import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SessionsModule } from '../sessions/sessions.module';
import {
  AdminAccountDeletionController,
  MeAccountDeletionController,
} from './account-deletion.controller';
import { AccountDeletionService } from './account-deletion.service';

@Module({
  imports: [SessionsModule, NotificationsModule, FilesModule],
  controllers: [MeAccountDeletionController, AdminAccountDeletionController],
  providers: [AccountDeletionService],
})
export class AccountDeletionModule {}
