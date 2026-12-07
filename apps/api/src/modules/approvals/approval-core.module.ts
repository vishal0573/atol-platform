import { Module } from '@nestjs/common';
import { EscalationModule } from '../escalation/escalation.module';
import { OrgModule } from '../org/org.module';
import { ApprovalWorkflow } from './approval-workflow.service';

/** Shared request/decide/notify steps for approvals raised by other modules (enquiries, placements, quotes). */
@Module({
  imports: [EscalationModule, OrgModule],
  providers: [ApprovalWorkflow],
  exports: [ApprovalWorkflow],
})
export class ApprovalCoreModule {}
