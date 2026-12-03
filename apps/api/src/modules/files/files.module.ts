import { Module } from '@nestjs/common';
import { FileStoreService } from './file-store.service';

/** Shared upload storage with size and content-type sniffing; used by documents, announcements and help videos. */
@Module({ providers: [FileStoreService], exports: [FileStoreService] })
export class FilesModule {}
