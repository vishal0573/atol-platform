import { PageContainer } from '@ant-design/pro-components';
import { Button } from 'antd';
import { Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import type { PermissionCode } from '@atol/shared';
import { Forbidden } from '@/components/Forbidden';
import { PageSkeleton } from '@/components/PageSkeleton';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore, hasPermission } from '@/stores/authStore';

const LocationsTab = lazy(() => import('./LocationsTab'));
const RoutesTab = lazy(() => import('./RoutesTab'));
const VehicleTypesTab = lazy(() => import('./VehicleTypesTab'));
const ClientsTab = lazy(() => import('./ClientsTab'));
const ReasonCodesTab = lazy(() => import('./ReasonCodesTab'));
const ListOptionsTab = lazy(() => import('./ListOptionsTab'));

interface TabDef {
  key: string;
  labelKey: string;
  perm: PermissionCode;
  Component: React.LazyExoticComponent<() => JSX.Element>;
}

/** Screens W-MST-01..05. Clients are gated by clients.*, the rest by masters.*. */
export const MASTER_TABS: TabDef[] = [
  {
    key: 'locations',
    labelKey: 'masters.tab.locations',
    perm: 'masters.view',
    Component: LocationsTab,
  },
  { key: 'routes', labelKey: 'masters.tab.routes', perm: 'masters.view', Component: RoutesTab },
  {
    key: 'vehicle-types',
    labelKey: 'masters.tab.vehicle_types',
    perm: 'masters.view',
    Component: VehicleTypesTab,
  },
  { key: 'clients', labelKey: 'masters.tab.clients', perm: 'clients.view', Component: ClientsTab },
  {
    key: 'reason-codes',
    labelKey: 'masters.tab.reason_codes',
    perm: 'masters.view',
    Component: ReasonCodesTab,
  },
  { key: 'lists', labelKey: 'masters.tab.lists', perm: 'masters.view', Component: ListOptionsTab },
];

export default function MastersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tab } = useParams();
  const me = useAuthStore((s) => s.me);
  const canImport = usePermission('import.run');
  const visible = MASTER_TABS.filter((d) => hasPermission(me, d.perm));

  if (visible.length === 0) return <Forbidden />;
  if (!tab) return <Navigate to={`/admin/masters/${visible[0]!.key}`} replace />;
  const active = MASTER_TABS.find((d) => d.key === tab);
  if (!active) return <Navigate to={`/admin/masters/${visible[0]!.key}`} replace />;
  if (!hasPermission(me, active.perm)) return <Forbidden />;
  const { Component } = active;

  return (
    <PageContainer
      title={t('masters.title')}
      tabList={visible.map((d) => ({ key: d.key, tab: t(d.labelKey) }))}
      tabActiveKey={active.key}
      onTabChange={(k) => navigate(`/admin/masters/${k}`)}
      extra={
        canImport
          ? [
              <Link key="imp" to="/admin/imports">
                <Button>{t('masters.open_imports')}</Button>
              </Link>,
            ]
          : undefined
      }
    >
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Component />
      </Suspense>
    </PageContainer>
  );
}
