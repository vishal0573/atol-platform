import { checkApprover, maxApproverRank, rankOfRoles } from './approval';
import { BLACKLIST_MACHINE, BLOCKING } from './blacklist.machine';

describe('blacklist approval rules', () => {
  const base = { requesterEmployeeId: 'bm', requesterRank: 8, ruleRank: 7 };

  it('a Branch Manager request is approved by RM or higher, not by another BM', () => {
    expect(
      checkApprover({ ...base, approverEmployeeId: 'x', approverRank: rankOfRoles(['RM']) }),
    ).toBe('OK');
    expect(
      checkApprover({
        ...base,
        approverEmployeeId: 'x',
        approverRank: rankOfRoles(['ZONAL_HEAD']),
      }),
    ).toBe('OK');
    expect(
      checkApprover({
        ...base,
        approverEmployeeId: 'x',
        approverRank: rankOfRoles(['BRANCH_MANAGER']),
      }),
    ).toBe('NOT_ELIGIBLE');
    expect(
      checkApprover({ ...base, approverEmployeeId: 'x', approverRank: rankOfRoles(['ADMIN']) }),
    ).toBe('NOT_ELIGIBLE');
  });

  it('nobody approves their own request, whatever their level', () => {
    expect(checkApprover({ ...base, approverEmployeeId: 'bm', approverRank: 1 })).toBe('SELF');
  });

  it('an RM request needs a Zonal Head or higher', () => {
    const rm = { requesterEmployeeId: 'rm', requesterRank: 7, ruleRank: 7 };
    expect(checkApprover({ ...rm, approverEmployeeId: 'x', approverRank: 7 })).toBe('NOT_ELIGIBLE');
    expect(checkApprover({ ...rm, approverEmployeeId: 'x', approverRank: 6 })).toBe('OK');
    expect(maxApproverRank(7, 7)).toBe(6);
  });

  it('a stricter rule (Zonal Head) excludes the RM', () => {
    expect(checkApprover({ ...base, ruleRank: 6, approverEmployeeId: 'x', approverRank: 7 })).toBe(
      'NOT_ELIGIBLE',
    );
  });
});

describe('blacklist entry machine', () => {
  it('follows product 04 section 1.9', () => {
    expect(BLACKLIST_MACHINE.next('REQUESTED', 'approve', 'ACTIVE')).toBe('ACTIVE');
    expect(BLACKLIST_MACHINE.next('REQUESTED', 'approve', 'APPROVED_SCHEDULED')).toBe(
      'APPROVED_SCHEDULED',
    );
    expect(BLACKLIST_MACHINE.next('APPROVED_SCHEDULED', 'activate')).toBe('ACTIVE');
    expect(BLACKLIST_MACHINE.next('ACTIVE', 'request_reinstatement')).toBe(
      'REINSTATEMENT_REQUESTED',
    );
    expect(BLACKLIST_MACHINE.next('REINSTATEMENT_REQUESTED', 'reinstate')).toBe('REINSTATED');
    expect(BLACKLIST_MACHINE.next('REINSTATEMENT_REQUESTED', 'reject_reinstatement')).toBe(
      'ACTIVE',
    );
    expect(BLACKLIST_MACHINE.next('ACTIVE', 'expire')).toBe('EXPIRED');
  });

  it('refuses reinstating without a request, and nothing leaves a final state', () => {
    expect(() => BLACKLIST_MACHINE.next('ACTIVE', 'reinstate')).toThrow();
    expect(() => BLACKLIST_MACHINE.next('REINSTATED', 'approve')).toThrow();
    expect(() => BLACKLIST_MACHINE.next('REJECTED', 'approve')).toThrow();
  });

  it('a pending reinstatement still blocks', () => {
    expect(BLOCKING).toContain('REINSTATEMENT_REQUESTED');
    expect(BLOCKING).not.toContain('APPROVED_SCHEDULED');
  });
});
