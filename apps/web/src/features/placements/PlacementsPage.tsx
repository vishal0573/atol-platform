import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Checkbox, Input, Progress, Select, Space, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { POLL_MS, useBranchLookup } from '@/features/enquiries/api';
import { useRequirementLive } from '@/features/enquiries/live';
import { ClientSelect } from '@/features/enquiries/pickers';
import { CargoTag } from '@/features/enquiries/CargoTag';
import { PriorityTag } from '@/features/enquiries/shared';
import { toOptions } from '@/features/org/ui';
import { useListParams } from '@/hooks/useListParams';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { PLACEMENT_STATUSES, placementStatusKey, usePlacementList, type Placement } from './api';
import { PlacementStatusChip } from './shared';

/** W-PLC-01: placement register with progress (confirmed of required), deadline and status. */
export default function PlacementsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canCreate = usePermission('placements.create');
  const lp = useListParams();
  const branches = useBranchLookup();
  const { connected } = useRequirementLive();
  const query = usePlacementList(lp.params, connected ? false : POLL_MS);

  const columns: AdminColumn<Placement>[] = [
    {
      key: 'number',
      title: t('plc.field.number'),
      card: 'title',
      render: (p) => <Link to={`/placements/${p.id}`}>{p.number}</Link>,
      renderTable: (p) => (
        <Space direction="vertical" size={2}>
          <Link to={`/placements/${p.id}`}>{p.number}</Link>
          <Space size={4} wrap>
            <PlacementStatusChip p={p} />
            <PriorityTag priority={p.priority} />
          </Space>
        </Space>
      ),
    },
    {
      key: 'status',
      title: t('enq.field.status'),
      card: 'badge',
      hideInTable: true,
      render: (p) => (
        <Space size={4} wrap>
          <PlacementStatusChip p={p} />
          <PriorityTag priority={p.priority} />
        </Space>
      ),
    },
    {
      key: 'client',
      title: `${t('enq.field.client')} / ${t('enq.field.branch')}`,
      render: (p) => (
        <Space direction="vertical" size={0}>
          <span>{p.client.name}</span>
          <Typography.Text type="secondary">{p.branch.name}</Typography.Text>
        </Space>
      ),
    },
    {
      key: 'route',
      title: `${t('enq.field.route')} / ${t('enq.field.vehicle_type')}`,
      render: (p) => (
        <Space direction="vertical" size={0}>
          <span>{`${p.route.origin.name} → ${p.route.destination.name}`}</span>
          <Typography.Text type="secondary">{p.vehicleType.name}</Typography.Text>
          <CargoTag value={p} />
        </Space>
      ),
    },
    {
      key: 'progress',
      title: t('plc.field.progress'),
      render: (p) => (
        <Space direction="vertical" size={0} style={{ minWidth: 120 }}>
          <span>
            {t('plc.progress', {
              confirmed: p.quantities.confirmed,
              required: p.quantities.required,
            })}
          </span>
          <Progress
            size="small"
            showInfo={false}
            percent={Math.round(
              (p.quantities.confirmed / Math.max(1, p.quantities.required)) * 100,
            )}
            aria-label={t('plc.progress', {
              confirmed: p.quantities.confirmed,
              required: p.quantities.required,
            })}
          />
        </Space>
      ),
    },
    {
      key: 'loading',
      title: `${t('plc.field.reporting')} / ${t('plc.field.deadline')}`,
      priority: 2,
      render: (p) => (
        <Space direction="vertical" size={0}>
          <span>{formatDateTime(p.loadingAt)}</span>
          <Typography.Text type="secondary">{formatDateTime(p.deadlineAt)}</Typography.Text>
        </Space>
      ),
    },
  ];

  const newButton = canCreate ? (
    <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/placements/new')}>
      {t('plc.action.new')}
    </Button>
  ) : undefined;
  const statusFilter = lp.filters.status?.split(',').filter(Boolean) ?? [];

  return (
    <PageContainer title={t('plc.list.title')}>
      <ListToolbar action={newButton}>
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('plc.list.search')}
          aria-label={t('plc.list.search')}
          style={{ width: 240 }}
        />
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          value={statusFilter}
          onChange={(v: string[]) => lp.setFilter('status', v.length ? v.join(',') : undefined)}
          options={PLACEMENT_STATUSES.map((s) => ({
            value: s,
            label: t(`status.placement.${placementStatusKey(s)}`),
          }))}
          placeholder={t('enq.field.status')}
          aria-label={t('enq.field.status')}
          style={{ width: 200 }}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          value={lp.filters.branchId}
          onChange={(v) => lp.setFilter('branchId', v)}
          options={toOptions(branches.data)}
          placeholder={t('enq.field.branch')}
          aria-label={t('enq.field.branch')}
          style={{ width: 170 }}
        />
        <div style={{ minWidth: 200 }}>
          <ClientSelect value={lp.filters.clientId} onChange={(v) => lp.setFilter('clientId', v)} />
        </div>
        <Checkbox
          checked={lp.filters.overdue === 'true'}
          onChange={(e) => lp.setFilter('overdue', e.target.checked ? 'true' : undefined)}
        >
          {t('plc.list.overdue_only')}
        </Checkbox>
        <Checkbox
          checked={lp.filters.mine === 'true'}
          onChange={(e) => lp.setFilter('mine', e.target.checked ? 'true' : undefined)}
        >
          {t('plc.list.mine')}
        </Checkbox>
      </ListToolbar>
      <AdminTable
        ariaLabel={t('plc.list.title')}
        query={query}
        columns={columns}
        rowKey={(p) => p.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        onRowClick={(p) => navigate(`/placements/${p.id}`)}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('plc.list.empty'),
          action: !lp.isFiltered ? newButton : undefined,
        }}
      />
    </PageContainer>
  );
}
