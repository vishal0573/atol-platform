import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { HelpController } from './help.controller';
import { HelpService } from './help.service';

/** M23 help: Hindi/English help videos, guided tours with seen state, helpdesk number (ATOL-614). */
@Module({
  imports: [FilesModule],
  controllers: [HelpController],
  providers: [HelpService],
})
export class HelpModule {}
