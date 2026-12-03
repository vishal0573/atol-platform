import { Module } from '@nestjs/common';
import { MessagingModule } from '../messaging/messaging.module';
import { OrgModule } from '../org/org.module';
import { MatchingModule } from '../supply/matching/matching.module';
import { MatchingService } from '../supply/matching/matching.service';
import { DistributionService } from './distribution.service';
import { NumberingService } from './numbering.service';
import { RequirementMessagingAdapter } from './messaging.adapter';
import { MATCHING_SERVICE, MESSAGING_SERVICE, MatchingPort } from './ports';
import { RequirementAudit } from './requirement-audit.service';
import { RequirementAccess } from './requirement-access.service';
import { RequirementClock } from './requirement-clock.service';
import { RequirementEvents } from './requirement-events.service';
import { TimersService } from './timers.service';

/**
 * Shared plumbing for enquiries and placements: numbering, recipient distribution (matching + messaging ports),
 * scope/visibility, working-hours clock, BullMQ `timers` queue and socket events.
 */
@Module({
  imports: [OrgModule, MatchingModule, MessagingModule],
  providers: [
    {
      provide: MATCHING_SERVICE,
      inject: [MatchingService],
      useFactory: (m: MatchingService): MatchingPort => ({
        match: (input) => m.matchDetailed(input),
      }),
    },
    RequirementMessagingAdapter,
    { provide: MESSAGING_SERVICE, useExisting: RequirementMessagingAdapter },
    DistributionService,
    NumberingService,
    RequirementAccess,
    RequirementAudit,
    RequirementClock,
    RequirementEvents,
    TimersService,
  ],
  exports: [
    MatchingModule,
    DistributionService,
    NumberingService,
    RequirementAccess,
    RequirementAudit,
    RequirementClock,
    RequirementEvents,
    TimersService,
  ],
})
export class RequirementsModule {}
