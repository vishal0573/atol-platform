import {
  ApartmentOutlined,
  LaptopOutlined,
  LogoutOutlined,
  SwapOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { ProLayout } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import { App, Button, Dropdown, Tag } from 'antd';
import { useEffect, useMemo, useRef } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { reportBoundaryError } from '@/lib/sentry';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { logout } from '@/api/auth';
import { api } from '@/api/axios';
import { ErrorState } from '@/components/ErrorState';
import { LanguageToggle } from '@/components/LanguageToggle';
import {
  AnnouncementBanner,
  AnnouncementsBell,
} from '@/features/announcements/AnnouncementsHeader';
import { GuidedTour } from '@/features/help/GuidedTour';
import { HelpButton } from '@/features/help/HelpButton';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { OfflineBanner } from '@/components/OfflineBanner';
import { notify } from '@/app/notify';
import { IdleGuard } from '@/features/shell/IdleGuard';
import { ShortcutsHost } from '@/features/shell/ShortcutsHost';
import { useBp } from '@/hooks/useBp';
import { hasPermission, useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { brand, layout, neutral } from '@/theme';
import { MENU_ENTRIES, type MenuEntry } from './menu';

interface RouteItem {
  path: string;
  name: string;
  icon?: React.ReactNode;
  hideInMenu?: boolean;
  routes?: RouteItem[];
}

/** ProLayout shell (ATOL-011): permission-filtered menu, breadcrumbs, language toggle, user menu. */
export function AppLayout() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const me = useAuthStore((s) => s.me);
  const collapsed = useUiStore((s) => s.siderCollapsed);
  const setCollapsed = useUiStore((s) => s.setSiderCollapsed);
  const bp = useBp();
  const isPhone = bp === 'xs';

  const routes = useMemo<RouteItem[]>(() => {
    const toItem = (m: MenuEntry): RouteItem => {
      const kids = m.children?.filter((c) => hasPermission(me, c.perm)).map(toItem);
      return {
        path: m.path,
        name: t(m.labelKey),
        icon: m.icon,
        ...(kids && kids.length > 0 ? { routes: kids } : {}),
      };
    };
    const visible = MENU_ENTRIES.filter((m) => hasPermission(me, m.perm)).map(toItem);
    const hidden: RouteItem[] = [
      { path: '/me/devices', name: t('sessions.devices.title'), hideInMenu: true },
      { path: '/notifications', name: t('notifications.title'), hideInMenu: true },
      { path: '/announcements', name: t('announcements.title'), hideInMenu: true },
      { path: '/help', name: t('help.title'), hideInMenu: true },
      ...(import.meta.env.DEV
        ? [{ path: '/dev/ui', name: t('nav.ui_showcase'), hideInMenu: true }]
        : []),
    ];
    return [...visible, ...hidden];
  }, [me, t]);

  // Page title per route ("Employees · ATOL") and, after a navigation, focus on the page so screen readers
  // announce it and the keyboard starts in the content (WCAG 2.4.2, 2.4.3). The longest matching menu path wins.
  // ProLayout writes document.title itself, so the title goes through its pageTitleRender.
  const pageName = useMemo(() => pageTitleFor(pathname, routes), [pathname, routes]);
  const docTitle = pageName ? `${pageName} · ${t('app.name')}` : t('app.name');
  const mainRef = useRef<HTMLElement>(null);
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = '';
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  const menuPaths = useMemo(() => routes.filter((r) => !r.hideInMenu).map((r) => r.path), [routes]);

  const onLogout = async (idle = false) => {
    try {
      await logout();
    } catch {
      void message.warning(t('auth.logout_failed'));
    } finally {
      qc.clear();
      navigate('/login', { replace: true });
      if (idle) notify.info(t('shell.idle.signed_out'));
    }
  };

  return (
    <ProLayout
      title={t('app.name')}
      logo="/atol-mark.svg"
      layout="mix"
      fixSiderbar
      fixedHeader
      siderWidth={layout.siderWidth}
      pageTitleRender={() => docTitle}
      breakpoint="lg"
      collapsed={collapsed}
      onCollapse={setCollapsed}
      location={{ pathname }}
      route={{ path: '/', routes }}
      menu={{ locale: false }}
      menuItemRender={(item, dom) => <Link to={item.path ?? '/'}>{dom}</Link>}
      token={{
        sider: {
          colorMenuBackground: brand.navySidebar,
          colorTextMenu: neutral.white,
          colorTextMenuSelected: neutral.white,
          // action blue: white text on it is 4.9:1 (brand blue is 3.7:1, too low for menu text)
          colorBgMenuItemSelected: brand.blueAction,
          colorTextMenuActive: neutral.white,
          colorBgMenuItemHover: brand.navy,
          colorTextMenuSecondary: neutral.white,
          colorTextMenuItemHover: neutral.white,
          colorMenuItemDivider: brand.navy,
        },
        header: {
          colorBgHeader: neutral.white,
          heightLayoutHeader: layout.headerHeight,
          colorHeaderTitle: brand.navy,
          colorTextMenu: brand.ink,
        },
        pageContainer: {
          paddingBlockPageContainerContent: 16,
          paddingInlinePageContainerContent: isPhone ? 16 : 24,
        },
      }}
      actionsRender={() => [
        <HelpButton key="help" />,
        <AnnouncementsBell key="ann" />,
        <NotificationBell key="bell" />,
        <LanguageToggle
          key="lang"
          size={isPhone ? 'small' : 'middle'}
          // keep the profile language in step (mobile and notifications follow it); best effort
          onChange={(language) => void api.patch('/me', { language }).catch(() => undefined)}
        />,
      ]}
      avatarProps={{
        render: () => (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'name', label: me?.name ?? '', disabled: true, icon: <UserOutlined /> },
                ...(me?.homeBranch
                  ? [
                      {
                        key: 'branch',
                        label: t('common.user_menu.branch', { name: me.homeBranch.name }),
                        disabled: true,
                        icon: <ApartmentOutlined />,
                      },
                    ]
                  : []),
                ...(me?.manager
                  ? [
                      {
                        key: 'manager',
                        label: t('common.user_menu.manager', { name: me.manager.name }),
                        disabled: true,
                        icon: <TeamOutlined />,
                      },
                    ]
                  : []),
                ...(me?.currentDelegation
                  ? [
                      {
                        key: 'delegation',
                        label: t(
                          me.currentDelegation.role === 'DELEGATE'
                            ? 'common.user_menu.covering'
                            : 'common.user_menu.covered_by',
                          { name: me.currentDelegation.counterpart.name },
                        ),
                        disabled: true,
                        icon: <SwapOutlined />,
                      },
                    ]
                  : []),
                {
                  key: 'devices',
                  label: t('sessions.menu.my_devices'),
                  icon: <LaptopOutlined />,
                  onClick: () => navigate('/me/devices'),
                },
                { type: 'divider' },
                {
                  key: 'logout',
                  label: t('common.button.sign_out'),
                  icon: <LogoutOutlined />,
                  onClick: () => void onLogout(),
                },
              ],
            }}
          >
            <Button type="text" aria-label={t('common.user_menu.aria')} icon={<UserOutlined />}>
              {!isPhone && me?.name}
              {bp !== 'sm' && !isPhone && me?.homeBranch && (
                <Tag style={{ marginInlineStart: 8, marginInlineEnd: 0 }}>{me.homeBranch.name}</Tag>
              )}
            </Button>
          </Dropdown>
        ),
      }}
    >
      <a href="#main-content" className="skip-link">
        {t('nav.skip_to_content')}
      </a>
      <IdleGuard onExpire={() => void onLogout(true)} />
      <ShortcutsHost menuPaths={menuPaths} />
      <OfflineBanner />
      <GuidedTour />
      <AnnouncementBanner />
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        <ErrorBoundary
          onError={reportBoundaryError}
          resetKeys={[pathname]}
          fallbackRender={({ error, resetErrorBoundary }) => (
            <ErrorState error={error} onRetry={resetErrorBoundary} />
          )}
        >
          <Outlet />
        </ErrorBoundary>
      </main>
    </ProLayout>
  );
}

/** Name of the menu entry that best matches the path (longest path prefix), for the browser tab title. */
export function pageTitleFor(pathname: string, routes: RouteItem[]): string | undefined {
  let best: { len: number; name: string } | undefined;
  const walk = (items: RouteItem[]) => {
    for (const r of items) {
      const p = r.path;
      const hit = p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(`${p}/`);
      if (hit && (!best || p.length > best.len)) best = { len: p.length, name: r.name };
      if (r.routes) walk(r.routes);
    }
  };
  walk(routes);
  return best?.name;
}
