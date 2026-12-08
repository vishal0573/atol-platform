import type { AuthUser } from '../../common/auth-user';
import { ApprovalWorkflow } from './approval-workflow.service';

/** The inbox filter of change requests mirrors `check` for CHANGE_REQUEST, so no per-row query is needed (review 2.2). */
describe('ApprovalWorkflow.changeRequestFilter', () => {
  const wf = new ApprovalWorkflow({} as never, {} as never, {} as never, {} as never);
  const user = (
    roles: string[],
    perms: string[] = ['access.approvals'],
    employeeId: string | null = 'e1',
  ) => ({ roles, permissions: new Set(perms), employeeId }) as unknown as AuthUser;

  it('is empty for a user who cannot decide change requests', () => {
    expect(wf.changeRequestFilter(user(['MD'], []))).toBeNull();
    expect(wf.changeRequestFilter(user(['MD'], ['access.approvals'], null))).toBeNull();
  });

  it("never includes the viewer's own requests", () => {
    expect(wf.changeRequestFilter(user(['MD']))).toMatchObject({
      type: 'CHANGE_REQUEST',
      requestedById: { not: 'e1' },
    });
  });

  it('an MD / Director sees what others sent, an administrator only what an MD / Director sent', () => {
    expect(wf.changeRequestFilter(user(['DIRECTOR']))).not.toHaveProperty('AND');
    const admin = wf.changeRequestFilter(user(['ADMIN'])) as { AND: unknown[] };
    const text = JSON.stringify(admin.AND);
    expect(text).toContain('"in":["MD","DIRECTOR"]');
    expect(text).toContain('"NOT"');
    expect(text).toContain('"ADMIN"');
  });
});
