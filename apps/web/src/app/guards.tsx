import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import type { PermissionCode } from '@atol/shared';
import { restoreSession } from '@/api/auth';
import { Forbidden } from '@/components/Forbidden';
import { usePermission } from '@/hooks/usePermission';
import ForcedPasswordChange from '@/features/auth/ForcedPasswordChange';
import { useAuthStore } from '@/stores/authStore';

/** Login URL that returns the user to where they were (doc 10 s3.2: redirect with return URL). */
export function loginUrl(from: string): string {
  return from === '/' || from.startsWith('/login')
    ? '/login'
    : `/login?next=${encodeURIComponent(from)}`;
}

/** Only same-origin paths are accepted as a return URL (open-redirect guard). */
export function safeNext(next: string | null): string {
  // same-site paths only: `//host` and `/\host` are read as another host by browsers
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
    ? next
    : '/';
}

/** Protects a route tree: restores the session on first load, redirects to /login when signed out. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const me = useAuthStore((s) => s.me);
  const loc = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    if (status === 'unknown') void restoreSession();
  }, [status]);

  if (status === 'unknown') {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }} role="status">
        <Spin size="large" tip={t('auth.restoring')}>
          <div style={{ padding: 40 }} />
        </Spin>
      </div>
    );
  }
  if (status === 'anonymous') {
    return <Navigate to={loginUrl(loc.pathname + loc.search)} replace />;
  }
  // an administrator reset: nothing else is reachable until the temporary password is replaced
  if (me?.mustChangePassword) return <ForcedPasswordChange />;
  return <>{children ?? <Outlet />}</>;
}

/** Shows the 403 page (never a blank screen) when the user lacks the permission. */
export function RequirePermission({
  perm,
  children,
}: {
  perm: PermissionCode[];
  children: ReactNode;
}) {
  const allowed = usePermission(perm);
  return allowed ? <>{children}</> : <Forbidden />;
}
