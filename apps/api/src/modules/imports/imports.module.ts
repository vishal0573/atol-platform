import { Module } from '@nestjs/common';
import { MastersModule } from '../masters/masters.module';
import { ImportFileStore } from './import-file.store';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';

/** M15 Excel import framework (ATOL-215): template, upload, row validation, preview, error file, approve, history. */
@Module({
  imports: [MastersModule],
  controllers: [ImportsController],
  providers: [ImportsService, ImportFileStore],
  exports: [ImportsService],
})
export class ImportsModule {}
