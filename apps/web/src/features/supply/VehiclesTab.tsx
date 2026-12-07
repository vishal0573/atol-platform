import { CheckCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Select, Space, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { StatusChip } from '@/components/StatusChip';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatDateTime } from '@/lib/dates';
import {
  FormDrawer,
  MasterTable,
  SearchBox,
  Toolbar,
  useListParams,
  type MasterColumn,
} from '../masters/shared';
import { FLEET_STATUSES, supplyKey, useSupplyList, type VehicleRow } from './api';
import { BlacklistBadge } from '@/features/blacklist/BlacklistBadge';
import { BlacklistTag, FleetStatusChip, VehicleTypeSelect } from './ui';
import { VehicleForm } from './VehicleForm';

const NO_FIELDS = z.object({});
export const isPendingVerification = (v: VehicleRow) => v.verifiedAt === null;

export default function VehiclesTab() {
  const { t } = useTranslation();
  const canCreate = usePermission('vendors.create');
  const canManage = usePermission('vendors.manage');
  const list = useListParams(['regNo', 'vehicleTypeId', 'isOwnFleet', 'status', 'isActive']);
  const query = useSupplyList<VehicleRow>('/vehicles', {
    page: list.page,
    pageSize: list.pageSize,
    ...list.values,
  });
  const [drawer, setDrawer] = useState<{ editing: VehicleRow | null } | null>(null);
  // The API has no verification filter, so "pending only" filters the loaded page here
  const [onlyPending, setOnlyPending] = useState(false);
  const [confirming, setConfirming] = useState<VehicleRow | null>(null);
  const verify = useIdempotentMutation<string, unknown>({
    mutationFn: async (id, config) => (await api.post(`/vehicles/${id}/verify`, {}, config)).data,
    invalidate: [supplyKey('/vehicles') as unknown as string[]],
  });

  const shown = (rows: VehicleRow[]) => (onlyPending ? rows.filter(isPendingVerification) : rows);

  const owner = (v: VehicleRow) =>
    v.isOwnFleet ? t('supply.vehicle.own_fleet') : (v.ownerVendor?.firm ?? t('common.dash'));

  const declared = (v: VehicleRow) => {
    const a = v.availability;
    if (!a) return t('common.dash');
    return a.state === 'AVAILABLE'
      ? t('supply.vehicle.avail.free', {
          at: a.availableFrom ? formatDateTime(a.availableFrom) : t('common.dash'),
          place: a.placeName ?? a.pin ?? t('common.dash'),
        })
      : t('supply.vehicle.avail.not');
  };

  const columns: MasterColumn<VehicleRow>[] = [
    {
      key: 'reg',
      title: t('supply.vehicle.field.reg_no'),
      priority: 1,
      render: (v) => <Typography.Text strong>{v.regNo}</Typography.Text>,
    },
    {
      key: 'type',
      title: t('supply.vehicle.field.type'),
      priority: 1,
      render: (v) => v.vehicleType.name,
    },
    { key: 'owner', title: t('supply.vehicle.field.owner'), priority: 2, render: owner },
    {
      key: 'status',
      title: t('supply.field.status'),
      priority: 1,
      render: (v) => (
        <Space direction="vertical" size={4}>
          {v.isActive ? (
            <FleetStatusChip status={v.status} />
          ) : (
            <Typography.Text type="secondary">{t('supply.inactive')}</Typography.Text>
          )}
          {isPendingVerification(v) && (
            <StatusChip entity="partner_vehicle" status="pending_verification" />
          )}
        </Space>
      ),
    },
    {
      key: 'loc',
      title: t('supply.vehicle.field.location'),
      priority: 2,
      render: (v) => v.currentLocation?.name ?? t('common.dash'),
    },
    {
      key: 'declared',
      title: t('supply.vehicle.field.declared'),
      priority: 2,
      render: (v) => (v.isOwnFleet ? t('common.dash') : declared(v)),
    },
    {
      key: 'rc',
      title: t('supply.vehicle.field.rc_expiry'),
      priority: 3,
      render: (v) => (v.rcExpiry ? formatDate(v.rcExpiry) : t('common.dash')),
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
              {t('supply.vehicle.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.regNo ?? ''}
          onChange={(regNo) => list.set({ regNo })}
          placeholder={t('supply.vehicle.search_placeholder')}
        />
        <div style={{ width: 220, maxWidth: '100%' }}>
          <VehicleTypeSelect
            value={list.values.vehicleTypeId || undefined}
            onChange={(v) => list.set({ vehicleTypeId: (v as string | undefined) || undefined })}
          />
        </div>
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
        <Select
          allowClear
          value={list.values.status || undefined}
          onChange={(v) => list.set({ status: v })}
          placeholder={t('supply.field.status')}
          aria-label={t('supply.field.status')}
          style={{ width: 190, maxWidth: '100%' }}
          options={FLEET_STATUSES.map((s) => ({
            value: s,
            label: t(`status.fleet_vehicle.${s.toLowerCase()}`),
          }))}
        />
        <Select
          allowClear
          value={onlyPending ? 'pending' : undefined}
          onChange={(v) => setOnlyPending(v === 'pending')}
          placeholder={t('supply.vehicle.verification.filter')}
          aria-label={t('supply.vehicle.verification.filter')}
          style={{ width: 210, maxWidth: '100%' }}
          options={[{ value: 'pending', label: t('status.partner_vehicle.pending_verification') }]}
        />
      </Toolbar>
      <QueryState
        query={query}
        isEmpty={(d) => shown(d.data).length === 0}
        empty={{
          filtered: list.filtered || onlyPending,
          onClearFilters: () => {
            list.clear();
            setOnlyPending(false);
          },
          action: canCreate && !list.filtered && (
            <Button type="primary" onClick={() => setDrawer({ editing: null })}>
              {t('supply.vehicle.add')}
            </Button>
          ),
        }}
      >
        {(d) => (
          <MasterTable
            rows={shown(d.data)}
            total={d.meta.total}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            loading={query.isFetching}
            columns={columns}
            actionsTitle={t('supply.field.actions')}
            actions={(v) =>
              canManage && (
                <Space wrap>
                  {isPendingVerification(v) && (
                    <Button
                      size="small"
                      type="primary"
                      icon={<CheckCircleOutlined />}
                      onClick={() => setConfirming(v)}
                    >
                      {t('supply.vehicle.verification.confirm')}
                    </Button>
                  )}
                  <Button size="small" onClick={() => setDrawer({ editing: v })}>
                    {t('supply.action.edit')}
                  </Button>
                </Space>
              )
            }
            renderCard={(v) => (
              <Space direction="vertical" size={4} style={{ width: '100%' }}>
                <Space style={{ justifyContent: 'space-between', width: '100%' }} align="start">
                  <Typography.Text strong>{v.regNo}</Typography.Text>
                  <FleetStatusChip status={v.status} />
                </Space>
                {isPendingVerification(v) && (
                  <StatusChip entity="partner_vehicle" status="pending_verification" />
                )}
                <Typography.Text type="secondary" style={{ overflowWrap: 'anywhere' }}>
                  {[v.vehicleType.name, owner(v)].join(' · ')}
                </Typography.Text>
                {!v.isOwnFleet && v.availability && (
                  <Typography.Text style={{ overflowWrap: 'anywhere' }}>
                    {declared(v)}
                  </Typography.Text>
                )}
                {v.blacklisted && <BlacklistTag text={t('supply.blacklisted')} />}
              </Space>
            )}
          />
        )}
      </QueryState>
      <ActionDialog
        open={!!confirming}
        title={t('supply.vehicle.verification.title', { reg: confirming?.regNo ?? '' })}
        intro={t('supply.vehicle.verification.intro')}
        okText={t('supply.vehicle.verification.confirm')}
        schema={NO_FIELDS}
        defaults={{}}
        onClose={() => setConfirming(null)}
        onConflict={() => setConfirming(null)}
        onSubmit={async () => {
          if (!confirming) return;
          await verify.mutateAsync(confirming.id);
          notify.success(t('supply.vehicle.verification.done', { reg: confirming.regNo }));
        }}
      >
        {() => null}
      </ActionDialog>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'supply.vehicle.edit' : 'supply.vehicle.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <>
            {drawer?.editing && (
              <div style={{ marginBottom: 12 }}>
                <BlacklistBadge entityType="VEHICLE" entityId={drawer.editing.id} />
              </div>
            )}
            <VehicleForm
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
