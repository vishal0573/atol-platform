/**
 * Who may approve a blacklist request (M11 US-02, product 04 section 1.9, approval rules): a person at or above the
 * level named by the `ApprovalRule` (default Regional Manager: "BM raises, RM approves") and always strictly above the
 * requester ("ZH / GM if the requester is an RM"). A level that is off or vacant is covered because anyone higher
 * qualifies. Nobody approves their own request (separation of duties).
 */

/** Role code -> Level.rank (docs/product/03 section 1). Roles without a rank (ADMIN, executives) never approve. */
export const ROLE_RANK: Readonly<Record<string, number>> = {
  MD: 1,
  DIRECTOR: 2,
  CMO: 3,
  CFO: 3,
  COO: 3,
  VP: 4,
  GM: 5,
  ZONAL_HEAD: 6,
  RM: 7,
  BRANCH_MANAGER: 8,
};

export const DEFAULT_APPROVER_RANK = 7;
const NONE = 99;

export const rankOfRoles = (roles: readonly string[]): number =>
  Math.min(NONE, ...roles.map((r) => ROLE_RANK[r] ?? NONE));

export type ApproverCheck = 'OK' | 'SELF' | 'NOT_ELIGIBLE';

export function checkApprover(i: {
  requesterEmployeeId: string;
  requesterRank: number;
  approverEmployeeId: string | undefined;
  approverRank: number;
  /** Rank named by the approval rule (smaller = higher authority). */
  ruleRank: number;
}): ApproverCheck {
  if (i.approverEmployeeId && i.approverEmployeeId === i.requesterEmployeeId) return 'SELF';
  const allowed = Math.min(i.ruleRank, i.requesterRank - 1);
  return i.approverRank <= allowed ? 'OK' : 'NOT_ELIGIBLE';
}

/** Highest rank number allowed to approve a request raised at `requesterRank`. */
export const maxApproverRank = (ruleRank: number, requesterRank: number): number =>
  Math.min(ruleRank, requesterRank - 1);
