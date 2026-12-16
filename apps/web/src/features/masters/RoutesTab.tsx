import { ArrowRightOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndianNumber } from '@atol/shared';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { toNumber, type Route } from './api';
import { RouteForm } from './RouteForm';
import {
  ActiveChip,
  ActiveFilter,
  FormDrawer,
  MasterTable,
  SearchBox,
  Toolbar,
  useListParams,
  useMasterList,
  useToggleActive,
  type MasterColumn,
} from './shared';

const routeName = (r: Route) => `${r.origin.name} → ${r.destination.name}`;

export default function RoutesTab() {
  const { t } = useTranslation();
  const canManage = usePermission('masters.manage');
  const list = useListParams(['q', 'isActive']);
  const query = useMasterList<Route>('/routes', list);
  const toggle = useToggleActive('/routes');
  const [drawer, setDrawer] = useState<{ editing: Route | null } | null>(null);

  const km = (r: Route) => {
    const v = toNumber(r.distanceKm);
    return v == null ? t('common.dash') : `${formatIndianNumber(v)} ${t('masters.unit.km')}`;
  };

  const columns: MasterColumn<Route>[] = [
    {
      key: 'route',
      title: t('masters.route.field.route'),
      priority: 1,
      render: (r) => (
        <Space>
          <Typography.Text strong>{r.origin.name}</Typography.Text>
          <ArrowRightOutlined aria-hidden />
          <Typography.Text strong>{r.destination.name}</Typography.Text>
        </Space>
      ),
    },
    { key: 'distance', title: t('masters.route.field.distance'), priority: 1, render: km },
    {
      key: 'transit',
      title: t('masters.route.field.transit_days'),
      priority: 2,
      render: (r) =>
        r.transitDays == null
          ? t('common.dash')
          : t('masters.route.transit_value', { count: r.transitDays }),
    },
    {
      key: 'notify_return',
      title: t('masters.route.field.notify_return'),
      priority: 3,
      render: (r) => t(r.notifyReturnVendors === false ? 'masters.no' : 'masters.yes'),
    },
    {
      key: 'stops',
      title: t('masters.route.field.stops'),
      priority: 2,
      render: (r) =>
        r.routeStops.length
          ? r.routeStops.map((s) => s.location.name).join(', ')
          : t('common.dash'),
    },
    {
      key: 'source',
      title: t('masters.route.field.source'),
      priority: 3,
      render: (r) =>
        r.distanceSource ? (
          <Tag>
            {t(`masters.route.source.${r.distanceSource.toLowerCase()}`, {
              defaultValue: r.distanceSource,
            })}
          </Tag>
        ) : (
          t('common.dash')
        ),
    },
    {
      key: 'return',
      title: t('masters.route.field.return'),
      priority: 3,
      render: (r) => t(r.returnRouteId ? 'masters.yes' : 'masters.no'),
    },
    {
      key: 'status',
      title: t('masters.field.status'),
      priority: 1,
      render: (r) => <ActiveChip active={r.isActive} />,
    },
  ];

  const actions = (r: Route) =>
    canManage ? (
      <Space wrap>
        <Button size="small" onClick={() => setDrawer({ editing: r })}>
          {t('masters.action.edit')}
        </Button>
        <Button
          size="small"
          danger={r.isActive}
          loading={toggle.pending}
          onClick={() => toggle.toggle(r, routeName(r))}
        >
          {t(r.isActive ? 'masters.action.deactivate' : 'masters.action.activate')}
        </Button>
      </Space>
    ) : null;

  return (
    <>
      <Toolbar
        action={
          canManage && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              block
              onClick={() => setDrawer({ editing: null })}
            >
              {t('masters.route.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('masters.route.search_placeholder')}
        />
        <ActiveFilter
          value={list.values.isActive ?? ''}
          onChange={(v) => list.set({ isActive: v })}
        />
      </Toolbar>
      <QueryState
        query={query}
        isEmpty={(d) => d.data.length === 0}
        empty={{
          filtered: list.filtered,
          onClearFilters: list.clear,
          action: canManage && !list.filtered && (
            <Button type="primary" onClick={() => setDrawer({ editing: null })}>
              {t('masters.route.add')}
            </Button>
          ),
        }}
      >
        {(d) => (
          <MasterTable
            rows={d.data}
            total={d.meta.total}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            loading={query.isFetching}
            columns={columns}
            actionsTitle={t('masters.field.actions')}
            actions={actions}
            renderCard={(r) => (
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Space style={{ justifyContent: 'space-between', width: '100%' }}>
                  <Typography.Text strong>{routeName(r)}</Typography.Text>
                  <ActiveChip active={r.isActive} />
                </Space>
                <Typography.Text type="secondary">{km(r)}</Typography.Text>
              </Space>
            )}
          />
        )}
      </QueryState>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.route.edit' : 'masters.route.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <RouteForm
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
