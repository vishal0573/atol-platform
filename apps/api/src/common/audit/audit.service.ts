import { Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { readAuditContext, snapshot } from './audit.extension';

export interface AuditEntry {
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  actorId?: string | null;
  actorRole?: string | null;
  branchId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string;
}

/** Append-only audit writes for events that are not plain row changes (login, logout, approvals, exports). */
@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cls: ClsService,
  ) {}

  async record(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const ctx = readAuditContext(this.cls);
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        actorId: entry.actorId ?? ctx.actorId ?? null,
        actorRole: entry.actorRole ?? ctx.actorRole ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        branchId: entry.branchId ?? ctx.branchId ?? null,
        before: snapshot(entry.before),
        after: snapshot(entry.after),
        reason: (entry.reason ?? ctx.reason)?.slice(0, 300) ?? null,
        ip: ctx.ip?.slice(0, 45) ?? null,
        device: ctx.device?.slice(0, 120) ?? null,
        requestId: ctx.requestId?.slice(0, 40) ?? null,
      },
    });
  }
}
