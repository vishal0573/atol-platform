import { Module } from '@nestjs/common';
import { EscalationModule } from '../escalation/escalation.module';
import { OrgModule } from '../org/org.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { EmailTaskService } from './email-task.service';
import { TaskAssignment } from './assignment.service';
import { TaskActions } from './task-actions.service';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

/** M07 tasks: creation on posting, assignment with backup, acknowledge / pause / reassign / escalate, scoped queries. */
@Module({
  imports: [EscalationModule, OrgModule, RequirementsModule],
  controllers: [TasksController],
  providers: [TasksService, TaskActions, TaskAssignment, EmailTaskService],
  exports: [TasksService, EmailTaskService],
})
export class TasksModule {}
