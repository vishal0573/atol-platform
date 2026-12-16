import { PlusOutlined } from '@ant-design/icons';
import { Button, Select, Space, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { useOptions } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import {
  FormDrawer,
  MasterTable,
  SearchBox,
  Toolbar,
  useListParams,
  type MasterColumn,
} from '../masters/shared';
import {
  APP_STATUSES,
  VENDOR_STATUSES,
  formatMobile,
  primaryContact,
  useSupplyList,
  type VendorSummary,
} from './api';
import { AppStatusChip, RouteSelect, VendorStars, VendorStatusChip, VendorTypeTag } from './ui';
import { VendorCreateForm } from './VendorForm';

export default function VendorsTab() {
  const { t } = useTranslation();
  const vendorTypeOptions = useOptions('VENDOR_TYPE');
  const navigate = useNavigate();
  const canCreate = usePermission('vendors.create');
  const list = useListParams(['q', 'type', 'status', 'routeId', 'appStatus']);
  const query = useSupplyList<VendorSummary>('/vendors', {
    page: list.page,
    pageSize: list.pageSize,
    ...list.values,
  });
  const [adding, setAdding] = useState(false);

  const open = (v: VendorSummary) => navigate(`/brokers/vendors/${v.id}`);

  const columns: MasterColumn<VendorSummary>[] = [
    {
      key: 'firm',
      title: t('supply.field.firm'),
      priority: 1,
      render: (v) => (
        <Space direction="vertical" size={0}>
          <Link to={`/brokers/vendors/${v.id}`}>
            <Typography.Text strong>{v.firm}</Typography.Text>
          </Link>
          <VendorStars rating={v.rating} compact />
        </Space>
      ),
    },
    {
      key: 'type',
      title: t('supply.field.type'),
      priority: 1,
      render: (v) => <VendorTypeTag type={v.type} />,
    },
    {
      key: 'status',
      title: t('supply.field.status'),
      priority: 1,
      render: (v) => <VendorStatusChip status={v.status} />,
    },
    {
      key: 'base',
      title: t('supply.field.base_location'),
      priority: 2,
      render: (v) => v.baseLocation?.name ?? t('common.dash'),
    },
    {
      key: 'contact',
      title: t('supply.field.primary_contact'),
      priority: 2,
      render: (v) => {
        const c = primaryContact(v);
        return c ? `${c.name}, ${formatMobile(c.mobile)}` : t('common.dash');
      },
    },
    {
      key: 'app',
      title: t('supply.field.app_status'),
      priority: 3,
      render: (v) => <AppStatusChip status={v.appStatus} />,
    },
  ];

  const filterSelect = (
    key: 'type' | 'status' | 'appStatus',
    options: { value: string; label: string }[],
    labelKey: string,
  ) => (
    <Select
      allowClear
      value={list.values[key] || undefined}
      onChange={(v) => list.set({ [key]: v })}
      placeholder={t(labelKey)}
      aria-label={t(labelKey)}
      style={{ width: 190, maxWidth: '100%' }}
      options={options}
    />
  );

  return (
    <>
      <Toolbar
        action={
          canCreate && (
            <Button type="primary" icon={<PlusOutlined />} block onClick={() => setAdding(true)}>
              {t('supply.vendor.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('supply.vendor.search_placeholder')}
        />
        {filterSelect('type', vendorTypeOptions, 'supply.field.type')}
        {filterSelect(
          'status',
          VENDOR_STATUSES.map((v) => ({ value: v, label: t(`status.vendor.${v.toLowerCase()}`) })),
          'supply.field.status',
        )}
        <div style={{ width: 260, maxWidth: '100%' }}>
          <RouteSelect
            value={list.values.routeId || undefined}
            onChange={(v) => list.set({ routeId: (v as string | undefined) || undefined })}
            placeholder={t('supply.filter.route')}
          />
        </div>
        {filterSelect(
          'appStatus',
          APP_STATUSES.map((v) => ({
            value: v,
            label: t(`status.vendor_app_status.${v.toLowerCase()}`),
          })),
          'supply.field.app_status',
        )}
      </Toolbar>
      <QueryState
        query={query}
        isEmpty={(d) => d.data.length === 0}
        empty={{
          filtered: list.filtered,
          onClearFilters: list.clear,
          action: canCreate && !list.filtered && (
            <Button type="primary" onClick={() => setAdding(true)}>
              {t('supply.vendor.add')}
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
            actions={(v) => (
              <Button size="small" onClick={() => open(v)}>
                {t('supply.action.open')}
              </Button>
            )}
            renderCard={(v) => {
              const c = primaryContact(v);
              return (
                <Space direction="vertical" size={4} style={{ width: '100%' }}>
                  <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
                    {v.firm}
                  </Typography.Text>
                  <VendorStars rating={v.rating} compact />
                  <Space wrap size={4}>
                    <VendorTypeTag type={v.type} />
                    <VendorStatusChip status={v.status} />
                  </Space>
                  <Typography.Text type="secondary" style={{ overflowWrap: 'anywhere' }}>
                    {[v.baseLocation?.name, c && `${c.name}, ${formatMobile(c.mobile)}`]
                      .filter(Boolean)
                      .join(' · ') || t('common.dash')}
                  </Typography.Text>
                </Space>
              );
            }}
          />
        )}
      </QueryState>
      <FormDrawer open={adding} title={t('supply.vendor.add')} onClose={() => setAdding(false)}>
        {(setDirty) => (
          <VendorCreateForm
            onDone={(created) => {
              setAdding(false);
              navigate(`/brokers/vendors/${created.id}?tab=routes`);
            }}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
