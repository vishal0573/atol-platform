import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router-dom';
import type { PermissionCode } from '@atol/shared';
import { RequirePermission } from './guards';

/**
 * Lazy route whose page is wrapped in RequirePermission (403 page, never blank) so the route
 * guard and the menu entry use the same permission list.
 */
export function guardedLazy(
  perm: PermissionCode[] | undefined,
  load: () => Promise<{ default: ComponentType }>,
): Pick<RouteObject, 'lazy'> {
  return {
    lazy: async () => {
      const Page = (await load()).default;
      return {
        element: perm ? (
          <RequirePermission perm={perm}>
            <Page />
          </RequirePermission>
        ) : (
          <Page />
        ),
      };
    },
  };
}
