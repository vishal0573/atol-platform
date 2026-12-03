import { Module } from '@nestjs/common';
import { BlacklistLookupService } from '../blacklist-lookup.service';
import { MatchingService } from './matching.service';

/** Import this module to inject `MatchingService` (enquiries, placements). Settings and Prisma are global. */
@Module({
  providers: [MatchingService, BlacklistLookupService],
  exports: [MatchingService, BlacklistLookupService],
})
export class MatchingModule {}
