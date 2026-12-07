import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QueueModule } from '../../common/queue/queue.module';
import { FilesModule } from './files.module';
import { FILES_QUEUE, OrphanUploadsWorker } from './orphan-uploads.worker';
import { OrphanUploadsService } from './orphan-uploads.service';

/** Scheduled cleanup of uploads that were never attached (24 h). */
@Module({
  imports: [QueueModule, BullModule.registerQueue({ name: FILES_QUEUE }), FilesModule],
  providers: [OrphanUploadsService, OrphanUploadsWorker],
  exports: [OrphanUploadsService],
})
export class OrphanUploadsModule {}
