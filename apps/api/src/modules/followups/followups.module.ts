import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrgModule } from '../org/org.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { FollowupsController } from './followups.controller';
import { FollowupsService } from './followups.service';

/** Follow-up calendar (ATOL-616): callbacks, promised rates, contract renewals, with working-hours aware reminder jobs. */
@Module({
  imports: [NotificationsModule, OrgModule, RequirementsModule],
  controllers: [FollowupsController],
  providers: [FollowupsService],
  exports: [FollowupsService],
})
export class FollowupsModule {}
