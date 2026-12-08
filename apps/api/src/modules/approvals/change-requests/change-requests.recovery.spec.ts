import type { ApprovalRequest } from '@prisma/client';
import type { AuthUser } from '../../../common/auth-user';
import type { ChangeKind } from './change-kinds';
import { ChangeRequestService } from './change-requests.service';

/** Apply and close are two steps; a failed close must never lead to a second apply (Task 2.5, D-95). */
describe('ChangeRequestService approve recovery', () => {
  const approver = { permissions: new Set(['config.manage']) } as unknown as AuthUser;
  const row = (over: Partial<ApprovalRequest> = {}): ApprovalRequest =>
    ({
      id: 'r1',
      type: 'CHANGE_REQUEST',
      status: 'PENDING',
      approverId: null,
      reason: 'because',
      payload: { kind: 'K', label: 'L', data: { a: 1 }, diff: [] },
      ...over,
    }) as unknown as ApprovalRequest;

  function setup() {
    const db = { ...row() } as ApprovalRequest;
    const apply = jest.fn(async () => undefined);
    const kind: ChangeKind = {
      kind: 'K',
      permission: 'config.manage',
      validate: jest.fn(async () => ({}) as never),
      describe: jest.fn(),
      apply,
    };
    const prisma = {
      approvalRequest: {
        updateMany: jest.fn(
          async (a: {
            where: { approverId?: string | null };
            data: { approverId?: string | null; payload?: unknown };
          }) => {
            const w = a.where;
            if ('approverId' in w && w.approverId !== db.approverId) return { count: 0 };
            Object.assign(db, a.data);
            return { count: 1 };
          },
        ),
      },
    };
    const audit = { record: jest.fn(async () => undefined) };
    const svc = new ChangeRequestService([kind], {} as never, prisma as never, audit as never);
    return { db, apply, svc, audit };
  }

  it('applies once, marks the request applied and keeps the claim', async () => {
    const { db, apply, svc } = setup();
    const res = await svc.approve(db, approver, 'e1');
    expect(apply).toHaveBeenCalledTimes(1);
    expect(res.resumed).toBe(false);
    expect(db.approverId).toBe('e1');
    expect((db.payload as { appliedAt?: string }).appliedAt).toBeTruthy();
  });

  it('after a failed close, the next attempt only closes: the change is not applied again', async () => {
    const { db, apply, svc } = setup();
    await svc.approve(db, approver, 'e1'); // applied; the caller's close then failed, the row stays PENDING + claimed
    const again = await svc.approve({ ...db } as ApprovalRequest, approver, 'e2');
    expect(apply).toHaveBeenCalledTimes(1);
    expect(again.resumed).toBe(true);
    expect(again.deciderId).toBe('e1');
  });

  it('after a claim was released by hand: a change that is already in place is closed, not applied again', async () => {
    const { db, apply, svc } = setup();
    const kind = (svc as unknown as { byKind: Map<string, ChangeKind> }).byKind.get('K')!;
    (kind.describe as jest.Mock).mockResolvedValue({ label: 'L', diff: [] }); // live record already matches
    const res = await svc.approve(db, approver, 'e2');
    expect(apply).not.toHaveBeenCalled();
    expect(res.resumed).toBe(false);
    expect((db.payload as { appliedAt?: string }).appliedAt).toBeTruthy();
  });

  it('a change that is still outstanding is applied', async () => {
    const { db, apply, svc } = setup();
    const kind = (svc as unknown as { byKind: Map<string, ChangeKind> }).byKind.get('K')!;
    (kind.describe as jest.Mock).mockResolvedValue({
      label: 'L',
      diff: [{ field: 'a', from: 0, to: 1 }],
    });
    await svc.approve(db, approver, 'e2');
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('a claimed request without the applied mark is never touched again', async () => {
    const { db, apply, svc } = setup();
    db.approverId = 'e1';
    await expect(svc.approve({ ...db } as ApprovalRequest, approver, 'e2')).rejects.toMatchObject({
      code: 'VERSION_CONFLICT',
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it('a failed application releases the claim', async () => {
    const { db, apply, svc } = setup();
    apply.mockRejectedValueOnce(new Error('boom'));
    await expect(svc.approve(db, approver, 'e1')).rejects.toThrow('boom');
    expect(db.approverId).toBeNull();
  });
});
