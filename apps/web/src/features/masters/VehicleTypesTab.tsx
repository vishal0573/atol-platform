import { PlusOutlined } from '@ant-design/icons';
import { Button, Select, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndianNumber } from '@atol/shared';
import { QueryState } from '@/components/QueryState';
import { useOptionLabel, useOptions } from '@/hooks/useOptions';
import { CargoTag } from '@/features/enquiries/CargoTag';
import { usePermission } from '@/hooks/usePermission';
import { toNumber, type VehicleType } from './api';
import { VehicleTypeForm } from './VehicleTypeForm';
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

export default function VehicleTypesTab() {
  const { t } = useTranslation();
  const categoryOptions = useOptions('VEHICLE_CATEGORY');
  const categoryLabel = useOptionLabel('VEHICLE_CATEGORY');
  const canManage = usePermission('masters.manage');
  const list = useListParams(['q', 'category', 'isActive']);
  const query = useMasterList<VehicleType>('/vehicle-types', list);
  const toggle = useToggleActive('/vehicle-types');
  const [drawer, setDrawer] = useState<{ editing: VehicleType | null } | null>(null);

  const num = (v: number | string | null, unit: string) => {
    const n = toNumber(v);
    return n == null ? t('common.dash') : `${formatIndianNumber(n)} ${t(unit)}`;
  };
  const category = (v: VehicleType) => <Tag>{categoryLabel(v.category)}</Tag>;

  const columns: MasterColumn<VehicleType>[] = [
    {
      key: 'name',
      title: t('masters.vehicle.field.name'),
      priority: 1,
      render: (r) => <Typography.Text strong>{r.name}</Typography.Text>,
    },
    { key: 'category', title: t('masters.vehicle.field.category'), priority: 1, render: category },
    {
      key: 'length',
      title: t('masters.vehicle.field.length'),
      priority: 2,
      render: (r) => num(r.lengthFt, 'masters.unit.ft'),
    },
    {
      key: 'width',
      title: t('masters.vehicle.field.width'),
      priority: 3,
      render: (r) => num(r.widthFt, 'masters.unit.ft'),
    },
    {
      key: 'height',
      title: t('masters.vehicle.field.height'),
      priority: 3,
      render: (r) => num(r.heightFt, 'masters.unit.ft'),
    },
    {
      key: 'cargo_class',
      title: t('masters.vehicle.field.cargo_class'),
      priority: 2,
      render: (r) => <CargoTag value={{ cargoClass: r.cargoClass }} classOnly />,
    },
    {
      key: 'capacity',
      title: t('masters.vehicle.field.capacity'),
      priority: 2,
      render: (r) => num(r.capacityT, 'masters.unit.tonne'),
    },
    {
      key: 'body',
      title: t('masters.vehicle.field.body'),
      priority: 3,
      render: (r) => r.body ?? t('common.dash'),
    },
    {
      key: 'axle',
      title: t('masters.vehicle.field.axle'),
      priority: 3,
      render: (r) => r.axle ?? t('common.dash'),
    },
    {
      key: 'status',
      title: t('masters.field.status'),
      priority: 1,
      render: (r) => <ActiveChip active={r.isActive} />,
    },
  ];

  const actions = (r: VehicleType) =>
    canManage ? (
      <Space wrap>
        <Button size="small" onClick={() => setDrawer({ editing: r })}>
          {t('masters.action.edit')}
        </Button>
        <Button
          size="small"
          danger={r.isActive}
          loading={toggle.pending}
          onClick={() => toggle.toggle(r, r.name)}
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
              {t('masters.vehicle.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('masters.vehicle.search_placeholder')}
        />
        <Select
          allowClear
          value={list.values.category || undefined}
          onChange={(v) => list.set({ category: v })}
          placeholder={t('masters.vehicle.field.category')}
          aria-label={t('masters.vehicle.field.category')}
          options={categoryOptions}
          style={{ width: 180 }}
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
              {t('masters.vehicle.add')}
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
                  <Typography.Text strong>{r.name}</Typography.Text>
                  <ActiveChip active={r.isActive} />
                </Space>
                <Space wrap>
                  {category(r)}
                  <Typography.Text type="secondary">
                    {[
                      num(r.lengthFt, 'masters.unit.ft'),
                      num(r.capacityT, 'masters.unit.tonne'),
                    ].join(' · ')}
                  </Typography.Text>
                  <CargoTag value={{ cargoClass: r.cargoClass }} classOnly />
                </Space>
              </Space>
            )}
          />
        )}
      </QueryState>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.vehicle.edit' : 'masters.vehicle.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <VehicleTypeForm
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
