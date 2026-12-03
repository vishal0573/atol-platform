import { Navigate } from 'react-router-dom';
import { Forbidden } from '@/components/Forbidden';
import { hasPermission, useAuthStore } from '@/stores/authStore';
import { MENU_ENTRIES, type MenuEntry } from './menu';

const firstAllowed = (
  entries: MenuEntry[],
  me: Parameters<typeof hasPermission>[0],
): string | null => {
  for (const e of entries) {
    if (!hasPermission(me, e.perm)) continue;
    if (e.children?.length) {
      const inner = firstAllowed(e.children, me);
      if (inner) return inner;
    } else return e.path;
  }
  return null;
};

/** `/admin` has no page of its own: go to the first sub-screen the user may open. */
export default function AdminHome() {
  const me = useAuthStore((s) => s.me);
  const admin = MENU_ENTRIES.find((m) => m.key === 'admin');
  const to = admin?.children ? firstAllowed(admin.children, me) : null;
  return to ? <Navigate to={to} replace /> : <Forbidden />;
}
