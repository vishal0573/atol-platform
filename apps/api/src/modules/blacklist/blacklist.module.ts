import { Module } from '@nestjs/common';
import { EscalationModule } from '../escalation/escalation.module';
import { OrgModule } from '../org/org.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { BlacklistController } from './blacklist.controller';
import { BlacklistService } from './blacklist.service';

/** M11 blacklist: request, approval by level, scheduled activation, reinstatement. Blocking checks: `BlacklistLookupService`. */
@Module({
  imports: [RequirementsModule, EscalationModule, OrgModule],
  controllers: [BlacklistController],
  providers: [BlacklistService],
  exports: [BlacklistService],
})
export class BlacklistModule {}
