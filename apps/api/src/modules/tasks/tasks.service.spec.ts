import { TasksService } from './tasks.service';

const req = {
  kind: 'PLACEMENT' as const,
  id: 'p1',
  number: 'PLC-1',
  priority: 'NORMAL' as const,
  branchId: 'b0',
  dueAt: new Date(),
  timerKind: 'placement' as const,
};

const build = (live: string[], recipients: (string | null)[]) => {
  const prisma = {
    requirementRecipient: {
      findMany: jest.fn().mockResolvedValue(recipients.map((branchId) => ({ branchId }))),
    },
    task: { findMany: jest.fn().mockResolvedValue(live.map((branchId) => ({ branchId }))) },
  };
  const svc = new TasksService(
    prisma as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const createBranchTask = jest
    .spyOn(svc, 'createBranchTask')
    .mockImplementation(async (_r, branchId) => ({ id: `t-${branchId}` }) as never);
  return { svc, prisma, createBranchTask };
};

describe('TasksService.onRequirementPosted', () => {
  it('checks live tasks with one query and creates one task per remaining branch', async () => {
    const { svc, prisma, createBranchTask } = build(['b2'], ['b1', 'b2', 'b3', null, 'b1']);
    const out = await svc.onRequirementPosted(req);
    expect(prisma.task.findMany).toHaveBeenCalledTimes(1);
    expect(createBranchTask.mock.calls.map((c) => c[1]).sort()).toEqual(['b0', 'b1', 'b3']);
    expect(out).toHaveLength(3);
  });

  it('is idempotent: a re-post with every branch already tasked creates nothing', async () => {
    const { svc, createBranchTask } = build(['b0', 'b1'], ['b1']);
    expect(await svc.onRequirementPosted(req)).toEqual([]);
    expect(createBranchTask).not.toHaveBeenCalled();
  });

  it('one failing branch does not stop the others and never throws into the posting', async () => {
    const { svc, createBranchTask } = build([], ['b1', 'b2']);
    createBranchTask.mockImplementation(async (_r, b) => {
      if (b === 'b1') throw new Error('boom');
      return { id: `t-${b}` } as never;
    });
    const out = await svc.onRequirementPosted(req);
    expect(out.map((t) => t.id).sort()).toEqual(['t-b0', 't-b2']);
  });

  it('handles more branches than one batch', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => `x${i}`);
    const { svc } = build([], ids);
    expect(await svc.onRequirementPosted(req)).toHaveLength(13);
  });
});
