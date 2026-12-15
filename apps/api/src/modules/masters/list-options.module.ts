import { Global, Module } from '@nestjs/common';
import { ListOptionsService } from './list-options.service';

/** Global so documents, enquiries and masters can validate against the admin-managed lists. */
@Global()
@Module({ providers: [ListOptionsService], exports: [ListOptionsService] })
export class ListOptionsModule {}
