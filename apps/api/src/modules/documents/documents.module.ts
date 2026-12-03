import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { FilesModule } from '../files/files.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

/** M23 document store (ATOL-616): scoped documents, signed expiring downloads, expiry reminders. */
@Module({
  imports: [FilesModule, NotificationsModule, RequirementsModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
