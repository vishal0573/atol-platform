import type { AuthUser } from '../../common/auth-user';
import { isApprover } from '../requirements/requirement-access.service';

/**
 * Which kinds of approval a staff user may decide. One place for `GET /approvals/pending` (who may open the list) and
 * `GET /me` (who gets the Approvals menu in the apps). The per-item rank, self and scope checks stay in the service.
 */
export interface ApprovalCapabilities {
  vendors: boolean;
  blacklist: boolean;
  deadlineExtension: boolean;
  costlierSelection: boolean;
  /** Administrative change requests of MD / Director (G1): holders of `access.approvals`. */
  changeRequests: boolean;
}

export const approvalCapabilities = (user: AuthUser): ApprovalCapabilities => {
  const staff = user.type === 'STAFF';
  return {
    vendors: staff && user.permissions.has('vendors.approve'),
    blacklist: staff && user.permissions.has('blacklist.approve'),
    deadlineExtension: staff && !!user.employeeId && isApprover(user),
    costlierSelection:
      staff && !!user.employeeId && user.permissions.has('quotes.approve_variance'),
    changeRequests: staff && !!user.employeeId && user.permissions.has('access.approvals'),
  };
};

export const canDecideAnyApproval = (user: AuthUser): boolean =>
  Object.values(approvalCapabilities(user)).some(Boolean);
