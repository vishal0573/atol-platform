import { Module } from '@nestjs/common';
import { ApprovalCoreModule } from '../approvals/approval-core.module';
import { FilesModule } from '../files/files.module';
import { PlacementsModule } from '../placements/placements.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { TasksModule } from '../tasks/tasks.module';
import { EnquiriesController } from './enquiries.controller';
import { EnquiryAttachmentsService } from './enquiry-attachments.service';
import { EnquiriesService } from './enquiries.service';

/** M03 enquiries: lifecycle, distribution, rate-sent tracking, conversion to placements. */
@Module({
  imports: [ApprovalCoreModule, FilesModule, RequirementsModule, PlacementsModule, TasksModule],
  controllers: [EnquiriesController],
  providers: [EnquiriesService, EnquiryAttachmentsService],
  exports: [EnquiriesService],
})
export class EnquiriesModule {}
