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
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';
import {
  AiSettingsKind,
  CHANGE_KINDS,
  FunnelTargetsKind,
  RoleFieldGroupsKind,
  RolePermissionsKind,
  SettingChangeKind,
} from './change-requests/change-kinds';
import { EmployeesKind, OrgLevelsKind, OrgStructureKind } from './change-requests/change-kinds-org';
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
  ],
  controllers: [ApprovalsController, ChangeRequestsController],
  providers: [
    ApprovalsService,
    ChangeRequestService,
    RolePermissionsKind,
    RoleFieldGroupsKind,
    SettingChangeKind,
    AiSettingsKind,
    FunnelTargetsKind,
    OrgStructureKind,
    OrgLevelsKind,
    EmployeesKind,
    // One registration per kind of administrative change; add the next kind here (G1)
    {
      provide: CHANGE_KINDS,
      useFactory: (...kinds: unknown[]) => kinds,
      inject: [
        RolePermissionsKind,
        RoleFieldGroupsKind,
        SettingChangeKind,
        AiSettingsKind,
        FunnelTargetsKind,
        OrgStructureKind,
        OrgLevelsKind,
        EmployeesKind,
      ],
    },
  ],
})
export class ApprovalsModule {}
