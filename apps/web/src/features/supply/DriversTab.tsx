import { BlacklistBadge } from '@/features/blacklist/BlacklistBadge';
import { PlusOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Select, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { formatDate } from '@/lib/dates';
import { statusColours } from '@/theme';
import {
  FormDrawer,
  MasterTable,
  SearchBox,
  Toolbar,
  useListParams,
  type MasterColumn,
} from '../masters/shared';
import { formatMobile, useSupplyList, type DriverRow } from './api';
import { DriverForm } from './DriverForm';

function LicenceExpiry({ d }: { d: DriverRow }) {
  const { t } = useTranslation();
  if (!d.licenceExpiry) return <>{t('common.dash')}</>;
  const c = statusColours.amber;
  return (
    <Space size={4} wrap>
      {formatDate(d.licenceExpiry)}
      {d.licenceExpiringSoon && (
        <Tag
          icon={<WarningOutlined style={{ color: c.solid }} />}
          style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
        >
          {t('supply.driver.expiring')}
        </Tag>
      )}
    </Space>
  );
}

export default function DriversTab() {
  const { t } = useTranslation();
  const canCreate = usePermission('vendors.create');
  const canManage = usePermission('vendors.manage');
  const list = useListParams(['q', 'isOwnFleet', 'isActive']);
  const query = useSupplyList<DriverRow>('/drivers', {
    page: list.page,
    pageSize: list.pageSize,
    ...list.values,
  });
  const [drawer, setDrawer] = useState<{ editing: DriverRow | null } | null>(null);

  const columns: MasterColumn<DriverRow>[] = [
    {
      key: 'name',
      title: t('supply.driver.field.name'),
      priority: 1,
      render: (d) => <Typography.Text strong>{d.name}</Typography.Text>,
    },
    {
      key: 'mobile',
      title: t('supply.driver.field.mobile'),
      priority: 1,
      render: (d) => formatMobile(d.mobile),
    },
    {
      key: 'licence',
      title: t('supply.driver.field.licence_no'),
      priority: 2,
      render: (d) => d.licenceNo ?? t('common.dash'),
    },
    {
      key: 'expiry',
      title: t('supply.driver.field.licence_expiry'),
      priority: 2,
      render: (d) => <LicenceExpiry d={d} />,
    },
    {
      key: 'source',
      title: t('supply.vehicle.field.source'),
      priority: 3,
      render: (d) =>
        d.isOwnFleet
          ? t('supply.vehicle.source.OWN')
          : (d.vendor?.firm ?? t('supply.vehicle.source.VENDOR')),
    },
    {
      key: 'active',
      title: t('supply.field.status'),
      priority: 3,
      render: (d) => t(d.isActive ? 'supply.active' : 'supply.inactive'),
    },
  ];

  return (
    <>
      <Toolbar
        action={
          canCreate && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              block
              onClick={() => setDrawer({ editing: null })}
            >
              {t('supply.driver.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('supply.driver.search_placeholder')}
        />
        <Select
          allowClear
          value={list.values.isOwnFleet || undefined}
          onChange={(v) => list.set({ isOwnFleet: v })}
          placeholder={t('supply.vehicle.field.source')}
          aria-label={t('supply.vehicle.field.source')}
          style={{ width: 170, maxWidth: '100%' }}
          options={[
            { value: 'true', label: t('supply.vehicle.source.OWN') },
            { value: 'false', label: t('supply.vehicle.source.VENDOR') },
          ]}
        />
      </Toolbar>
      <QueryState
        query={query}
        isEmpty={(d) => d.data.length === 0}
        empty={{
          filtered: list.filtered,
          onClearFilters: list.clear,
          action: canCreate && !list.filtered && (
            <Button type="primary" onClick={() => setDrawer({ editing: null })}>
              {t('supply.driver.add')}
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
            actionsTitle={t('supply.field.actions')}
            actions={(r) =>
              canManage && (
                <Button size="small" onClick={() => setDrawer({ editing: r })}>
                  {t('supply.action.edit')}
                </Button>
              )
            }
            renderCard={(r) => (
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Typography.Text strong>{r.name}</Typography.Text>
                <Typography.Text type="secondary">{formatMobile(r.mobile)}</Typography.Text>
                {!r.isOwnFleet && r.vendor && (
                  <Typography.Text type="secondary">{r.vendor.firm}</Typography.Text>
                )}
                <LicenceExpiry d={r} />
              </Space>
            )}
          />
        )}
      </QueryState>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'supply.driver.edit' : 'supply.driver.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <>
            {drawer?.editing && (
              <div style={{ marginBottom: 12 }}>
                <BlacklistBadge entityType="DRIVER" entityId={drawer.editing.id} />
              </div>
            )}
            <DriverForm
              key={drawer?.editing?.id ?? 'new'}
              editing={drawer?.editing ?? null}
              onDone={() => setDrawer(null)}
              setDirty={setDirty}
            />
          </>
        )}
      </FormDrawer>
    </>
  );
}
