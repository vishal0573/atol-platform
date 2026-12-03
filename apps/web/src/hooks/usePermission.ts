import type { PermissionCode } from '@atol/shared';
import { hasPermission, useAuthStore } from '@/stores/authStore';

/** UI convenience only: the server enforces permissions. `perm` array means "any of". */
export function usePermission(perm?: PermissionCode | PermissionCode[]): boolean {
  const me = useAuthStore((s) => s.me);
  return hasPermission(me, perm);
}
