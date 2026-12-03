import { PrismaService } from '../../common/prisma/prisma.service';
import { OPEN_STATUSES } from '../enquiries/domain/enquiry.machine';
import { ACTIVE_PLACEMENT } from '../placements/domain/placement.machine';

export interface RequirementInfo {
  kind: 'PLACEMENT' | 'ENQUIRY' | 'EMAIL' | null;
  id: string | null;
  number: string | null;
  /** False once the requirement is cancelled, closed, completed or failed: its tasks stop (never reopened). */
  alive: boolean;
}

/** Reads the placement / enquiry a task belongs to (tasks without one, e.g. GENERAL, stay alive until completed). */
export async function loadRequirementInfo(
  prisma: PrismaService,
  t: { placementId: string | null; enquiryId: string | null; emailThreadId?: string | null },
): Promise<RequirementInfo> {
  if (t.placementId) {
    const p = await prisma.placement.findUnique({
      where: { id: t.placementId },
      select: { number: true, status: true },
    });
    return {
      kind: 'PLACEMENT',
      id: t.placementId,
      number: p?.number ?? null,
      alive: !!p && ACTIVE_PLACEMENT.includes(p.status),
    };
  }
  if (t.enquiryId) {
    const e = await prisma.enquiry.findUnique({
      where: { id: t.enquiryId },
      select: { number: true, status: true },
    });
    return {
      kind: 'ENQUIRY',
      id: t.enquiryId,
      number: e?.number ?? null,
      alive: !!e && OPEN_STATUSES.includes(e.status),
    };
  }
  if (t.emailThreadId) {
    // an email task lives until the thread is answered or closed (the subject stands in for the number)
    const th = await prisma.emailThread.findUnique({
      where: { id: t.emailThreadId },
      select: { subject: true, status: true },
    });
    return {
      kind: 'EMAIL',
      id: t.emailThreadId,
      number: th?.subject.slice(0, 80) ?? null,
      alive: !!th && (th.status === 'NEW' || th.status === 'IN_PROGRESS'),
    };
  }
  return { kind: null, id: null, number: null, alive: true };
}
