import { Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';

/** Audit rows for enquiry/placement/allocation state changes (CLAUDE.md: every state change is audited). */
@Injectable()
export class RequirementAudit {
  constructor(private readonly audit: AuditService) {}

  transition(
    tx: Prisma.TransactionClient,
    p: {
      entity: 'Enquiry' | 'Placement' | 'PlacementAllocation' | 'RequirementRecipient' | 'Quote';
      id: string;
      branchId?: string | null;
      from?: string | null;
      to?: string | null;
      action: string;
      reason?: string;
      /** Extra context, e.g. reason code, quantities. Keep free of secrets. */
      data?: Record<string, unknown>;
      before?: unknown;
      system?: boolean;
      kind?: AuditAction;
    },
  ): Promise<void> {
    return this.audit.record(
      {
        action: p.kind ?? 'UPDATE',
        entity: p.entity,
        entityId: p.id,
        branchId: p.branchId ?? undefined,
        actorRole: p.system ? 'SYSTEM' : undefined,
        before: p.before ?? (p.from ? { status: p.from } : undefined),
        after: { ...(p.to ? { status: p.to } : {}), action: p.action, ...(p.data ?? {}) },
        reason: p.reason,
      },
      tx,
    );
  }
}
