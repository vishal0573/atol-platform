import { Module } from '@nestjs/common';
import { EnquiriesModule } from '../enquiries/enquiries.module';
import { PlacementsModule } from '../placements/placements.module';
import { QuotesModule } from '../quotes/quotes.module';
import { ApprovalCoreModule } from './approval-core.module';
import { BlacklistModule } from '../blacklist/blacklist.module';
import { SupplyModule } from '../supply/supply.module';
import { AccessAdminModule } from '../access/access-admin.module';
import { ConfigAdminModule } from '../config/config-admin.module';
import { OrgModule } from '../org/org.module';
import { EscalationModule } from '../escalation/escalation.module';
import { DrilldownModule } from '../drilldown/drilldown.module';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';
import { CHANGE_KINDS } from './change-requests/change-kinds';
import { ALL_CHANGE_KIND_CLASSES } from './change-requests/change-kinds-registry';
import { ChangeRequestsController } from './change-requests/change-requests.controller';
import { ChangeRequestService } from './change-requests/change-requests.service';

/** US-M21-08: one "pending approvals in my scope" list over vendor onboarding and blacklist decisions. */
@Module({
  imports: [
    SupplyModule,
    BlacklistModule,
    ApprovalCoreModule,
    EnquiriesModule,
    PlacementsModule,
    QuotesModule,
    AccessAdminModule,
    ConfigAdminModule,
    OrgModule,
    EscalationModule,
    DrilldownModule,
  ],
  controllers: [ApprovalsController, ChangeRequestsController],
  providers: [
    ApprovalsService,
    ChangeRequestService,
    ...ALL_CHANGE_KIND_CLASSES,
    // One registration per kind of administrative change: add the next kind to ALL_CHANGE_KIND_CLASSES (G1, D-95)
    {
      provide: CHANGE_KINDS,
      useFactory: (...kinds: unknown[]) => kinds,
      inject: [...ALL_CHANGE_KIND_CLASSES],
    },
  ],
})
export class ApprovalsModule {}
