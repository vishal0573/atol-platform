import { create } from 'zustand';
import type { Language, PermissionCode } from '@atol/shared';

/** Shape of GET /me (docs/architecture/03-api-spec.md 6.1). Unknown extras are ignored. */
export interface Me {
  id: string;
  /** The signed-in employee (null for non-staff); used for "Assign to me". */
  employeeId?: string | null;
  name: string;
  email?: string | null;
  mobile?: string | null;
  roles?: { code: string; name: string; dataScope: string }[];
  permissions: string[];
  /** Holds a permission that decides at least one kind of approval (GET /me). */
  canDecideApprovals?: boolean;
  /** Permission codes whose writes this user sends as a change request instead of saving (GET /me, D-97). */
  changeApproval?: string[];
  /** Confidential field groups the user may see (client_rate, outstanding...). */
  fieldGroups?: string[];
  language?: Language;
  /** Set after an administrator reset: only the change-password screen is reachable. */
  mustChangePassword?: boolean;
  homeBranch?: { id: string; code: string; name: string } | null;
  manager?: { id: string; name: string; designation: string } | null;
  backup?: { id: string; name: string } | null;
  /** Delegation in force today, as delegator or delegate. */
  currentDelegation?: {
    id: string;
    role: 'DELEGATOR' | 'DELEGATE';
    counterpart: { id: string; name: string };
    fromAt: string;
    toAt: string;
    reason: string | null;
  } | null;
}

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

interface AuthState {
  status: AuthStatus;
  /** Access token lives in memory only (doc 10 s3.2). */
  accessToken: string | null;
  me: Me | null;
  setAccessToken: (token: string | null) => void;
  setMe: (me: Me) => void;
  setAuthenticated: (token: string, me?: Me | null) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'unknown',
  accessToken: null,
  me: null,
  setAccessToken: (accessToken) => set({ accessToken }),
  setMe: (me) => set({ me, status: 'authenticated' }),
  setAuthenticated: (accessToken, me = null) =>
    set((s) => ({ accessToken, me: me ?? s.me, status: 'authenticated' })),
  clear: () => set({ accessToken: null, me: null, status: 'anonymous' }),
}));

export const getAccessToken = (): string | null => useAuthStore.getState().accessToken;

export function hasPermission(
  me: Me | null,
  perm: PermissionCode | PermissionCode[] | undefined,
): boolean {
  if (!perm) return true;
  if (!me) return false;
  const set = new Set(me.permissions);
  return (Array.isArray(perm) ? perm : [perm]).some((p) => set.has(p));
}
