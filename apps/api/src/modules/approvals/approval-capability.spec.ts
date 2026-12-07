import type { AuthUser } from '../../common/auth-user';
import { approvalCapabilities, canDecideAnyApproval } from './approval-capability';

const user = (over: Partial<AuthUser> & { perms?: string[] }): AuthUser =>
  ({
    id: 'u1',
    type: 'STAFF',
    employeeId: 'e1',
    deviceId: 'd',
    roles: [],
    permissions: new Set(over.perms ?? []),
    fieldGroups: new Set(),
    language: 'en',
    scope: { scope: 'OWN', company: false, zoneIds: [], regionIds: [], branchIds: [] },
    ...over,
  }) as AuthUser;

describe('approval capabilities', () => {
  it('lets a vendor approver in', () => {
    expect(approvalCapabilities(user({ perms: ['vendors.approve'] })).vendors).toBe(true);
    expect(canDecideAnyApproval(user({ perms: ['blacklist.approve'] }))).toBe(true);
  });

  it('lets a Director who only decides extensions and costlier quotes in', () => {
    const d = user({ roles: ['DIRECTOR'], perms: ['quotes.approve_variance'] });
    expect(canDecideAnyApproval(d)).toBe(true);
    expect(approvalCapabilities(d)).toMatchObject({ vendors: false, deadlineExtension: true });
  });

  it('keeps an executive out', () => {
    expect(canDecideAnyApproval(user({ roles: ['OPS_EXEC'], perms: ['tasks.view'] }))).toBe(false);
  });

  it('never grants a vendor user or a user without an employee record', () => {
    expect(canDecideAnyApproval(user({ type: 'VENDOR', roles: ['DIRECTOR'] }))).toBe(false);
    expect(canDecideAnyApproval(user({ employeeId: undefined, roles: ['CMO'] }))).toBe(false);
  });
});
