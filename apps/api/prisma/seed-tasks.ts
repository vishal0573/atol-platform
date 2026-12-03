import { Prisma, PrismaClient } from '@prisma/client';
import { buildLadder } from '../src/modules/tasks/domain/ladder';

const MIN = 60_000;

/**
 * Approval rules for the blacklist (RM approves what a BM raises, Q-12) plus demo tasks (one overdue, one escalated
 * to the Branch Manager) and one pending blacklist request for Mumbai. Idempotent: fixed demo markers / open-entry
 * checks. Runs after the supply and demand seeds. Demo data only (seed.ts skips it in production).
 */
export async function seedTasks(prisma: PrismaClient, roleIds: Map<string, string>): Promise<void> {
  const rmRole = roleIds.get('RM');
  if (rmRole) {
    for (const type of ['BLACKLIST', 'BLACKLIST_LIFT'] as const) {
      const found = await prisma.approvalRule.findFirst({ where: { type, verticalId: null } });
      if (!found)
        await prisma.approvalRule.create({
          data: { type, approverRoleId: rmRole, isActive: true },
        });
    }
  }

  const mumbai = await prisma.branch.findFirst({ where: { code: 'MUM' } });
  const exec = await prisma.employee.findUnique({ where: { email: 'exec.mumbai@atol.local' } });
  const bm = await prisma.employee.findUnique({ where: { email: 'bm.mumbai@atol.local' } });
  if (!mumbai || !exec || !bm) return;

  const now = Date.now();
  const demo = async (marker: 'overdue' | 'escalated', createdAgoMin: number, level: number) => {
    const found = await prisma.task.findFirst({
      where: { type: 'GENERAL', policy: { path: ['demo'], equals: marker } },
    });
    if (found) return;
    const createdAt = new Date(now - createdAgoMin * MIN);
    const policy = buildLadder({
      kind: 'placement',
      createdAt,
      ackMin: 10,
      stepMin: 10,
      dueAt: new Date(createdAt.getTime() + 45 * MIN),
      calendar: null,
    });
    const task = await prisma.task.create({
      data: {
        type: 'GENERAL',
        assigneeId: exec.id,
        backupId: bm.id,
        branchId: mumbai.id,
        priority: 'URGENT',
        createdAt,
        ackDueAt: new Date(policy.ackDueAt),
        dueAt: new Date(createdAt.getTime() + 45 * MIN),
        escalationLevel: level,
        overdue: true,
        policy: { ...policy, demo: marker } as unknown as Prisma.InputJsonValue,
      },
    });
    await prisma.taskEvent.create({
      data: { taskId: task.id, event: 'CREATED', data: { demo: true } },
    });
    if (level >= 1) {
      await prisma.taskEscalation.create({
        data: {
          taskId: task.id,
          level,
          reason: 'ACK_OVERDUE',
          targetEmployeeId: bm.id,
          notifiedIds: [bm.id],
          jobId: `demo_${task.id}_${level}`,
          firedAt: new Date(createdAt.getTime() + 20 * MIN),
        },
      });
      await prisma.taskEvent.create({
        data: {
          taskId: task.id,
          event: 'ESCALATED',
          data: { level, targetEmployeeId: bm.id, demo: true },
        },
      });
    }
  };
  await demo('overdue', 60, 0);
  await demo('escalated', 35, 1);

  // one pending blacklist request (BM Mumbai asks to blacklist a demo broker)
  const vendor = await prisma.vendor.findFirst({ where: { code: 'SV-BRK-1' } });
  const reason = await prisma.reasonCode.findFirst({
    where: { type: 'BLACKLIST', code: 'REPEATED_BACKOUT' },
  });
  if (vendor && reason) {
    const open = await prisma.blacklistEntry.findFirst({
      where: {
        entityId: vendor.id,
        status: { in: ['REQUESTED', 'APPROVED_SCHEDULED', 'ACTIVE', 'REINSTATEMENT_REQUESTED'] },
      },
    });
    if (!open) {
      const entry = await prisma.blacklistEntry.create({
        data: {
          entityType: 'VENDOR',
          entityId: vendor.id,
          kind: 'BLACKLIST',
          status: 'REQUESTED',
          reasonId: reason.id,
          remarks: 'Demo request: backed out of three confirmed placements this month',
          requestedById: bm.id,
        },
      });
      await prisma.approvalRequest.create({
        data: {
          type: 'BLACKLIST',
          entityType: 'BlacklistEntry',
          entityId: entry.id,
          requestedById: bm.id,
          reason: entry.remarks,
          payload: { entityType: 'VENDOR', entityId: vendor.id, kind: 'BLACKLIST' },
        },
      });
    }
  }
}
