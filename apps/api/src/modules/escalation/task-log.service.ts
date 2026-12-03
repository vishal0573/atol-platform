import { Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';

/** Task history (`task_events`, kept forever) and the audit trail for every task state change. */
@Injectable()
export class TaskLog {
  constructor(private readonly audit: AuditService) {}

  event(
    tx: Prisma.TransactionClient,
    taskId: string,
    event: string,
    actorId: string | null,
    data?: Record<string, unknown>,
  ) {
    return tx.taskEvent.create({
      data: { taskId, event, actorId, data: (data ?? undefined) as Prisma.InputJsonValue },
    });
  }

  record(
    tx: Prisma.TransactionClient,
    p: {
      taskId: string;
      branchId: string;
      action: string;
      from?: string | null;
      to?: string | null;
      reason?: string;
      data?: Record<string, unknown>;
      system?: boolean;
      kind?: AuditAction;
    },
  ) {
    return this.audit.record(
      {
        action: p.kind ?? 'UPDATE',
        entity: 'Task',
        entityId: p.taskId,
        branchId: p.branchId,
        actorRole: p.system ? 'SYSTEM' : undefined,
        before: p.from ? { status: p.from } : undefined,
        after: { ...(p.to ? { status: p.to } : {}), action: p.action, ...(p.data ?? {}) },
        reason: p.reason,
      },
      tx,
    );
  }
}
