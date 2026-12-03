import { Module } from '@nestjs/common';
import { MessagingModule } from '../messaging/messaging.module';
import { OrgModule } from '../org/org.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { EscalationQuery } from './escalation-query.service';
import { EscalationController } from './escalation.controller';
import { EscalationService } from './escalation.service';
import { TaskLog } from './task-log.service';
import { TaskNotifier } from './task-notifier.service';
import { TaskTimers } from './task-timers.service';

/** Escalation ladder runtime (M07): BullMQ job handlers on the shared `timers` queue, chain resolution, notifications. */
@Module({
  imports: [RequirementsModule, OrgModule, MessagingModule],
  controllers: [EscalationController],
  providers: [EscalationService, EscalationQuery, TaskTimers, TaskNotifier, TaskLog],
  exports: [EscalationService, TaskTimers, TaskNotifier, TaskLog],
})
export class EscalationModule {}
