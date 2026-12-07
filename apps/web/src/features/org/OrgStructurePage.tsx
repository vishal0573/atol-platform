import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Input, Popconfirm, Select, Space, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { handleApiError } from '@/api/errorHandler';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { FormDrawer } from '@/components/FormDrawer';
import { usePermission } from '@/hooks/usePermission';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { ListToolbar } from '@/components/ListToolbar';
import { useListParams } from '@/hooks/useListParams';
import {
  orgKeys,
  useBranches,
  useRegions,
  useZones,
  type Branch,
  type Region,
  type Zone,
} from './api';
import { BranchForm, RegionForm, ZoneForm } from './StructureForms';
import { ActiveChip, VacantTag, toOptions } from './ui';
import { orgWrite, savedToast, OrgChangeHost } from './orgWrite';

type TabKey = 'zones' | 'regions' | 'branches';
const TABS: TabKey[] = ['zones', 'regions', 'branches'];

/** W-ORG-01 / W-ORG-02: zones, regions and branches (US-M01-01, US-M01-02). */
export default function OrgStructurePage() {
  const { t } = useTranslation();
  const [sp, setSp] = useSearchParams();
  const tab = (TABS as string[]).includes(sp.get('tab') ?? '')
    ? (sp.get('tab') as TabKey)
    : 'zones';
  return (
    <PageContainer
      title={t('org.structure.title')}
      tabList={TABS.map((k) => ({ key: k, tab: t(`org.structure.tab.${k}`) }))}
      tabActiveKey={tab}
      onTabChange={(k) => setSp({ tab: k }, { replace: true })}
    >
      {tab === 'zones' && <ZonesTab />}
      {tab === 'regions' && <RegionsTab />}
      {tab === 'branches' && <BranchesTab />}
      <OrgChangeHost />
    </PageContainer>
  );
}

function useActiveToggle(path: string) {
  const { t } = useTranslation();
  return useIdempotentMutation<{ id: string; isActive: boolean }>({
    mutationFn: (v, config) =>
      orgWrite('patch', `${path}/${v.id}`, { isActive: v.isActive }, config),
    invalidate: [orgKeys.all],
    onSuccess: () => savedToast(t('org.toast.saved')),
  });
}

function ActiveToggle({
  row,
  path,
  canManage,
}: {
  row: { id: string; name: string; isActive: boolean };
  path: string;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const toggle = useActiveToggle(path);
  if (!canManage) return null;
  const next = !row.isActive;
  return (
    <Popconfirm
      title={t(next ? 'org.confirm.activate' : 'org.confirm.deactivate', { name: row.name })}
      okText={t('org.action.yes')}
      cancelText={t('common.button.cancel')}
      onConfirm={() =>
        toggle.mutateAsync({ id: row.id, isActive: next }).catch((e) => handleApiError(e))
      }
    >
      <Button size="small" type="link" loading={toggle.isPending} danger={!next}>
        {t(next ? 'org.action.activate' : 'org.action.deactivate')}
      </Button>
    </Popconfirm>
  );
}

function Toolbar({
  search,
  onSearch,
  canManage,
  addLabel,
  onAdd,
  children,
}: {
  search: string;
  onSearch: (v: string) => void;
  canManage: boolean;
  addLabel: string;
  onAdd: () => void;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <ListToolbar
      action={
        canManage ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={onAdd}>
            {addLabel}
          </Button>
        ) : undefined
      }
    >
      <>
        <Input.Search
          allowClear
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={t('org.search_placeholder')}
          aria-label={t('org.search_placeholder')}
          style={{ width: 240 }}
        />
        {children}
      </>
    </ListToolbar>
  );
}

const activeOptions = (t: (k: string) => string) => [
  { value: 'true', label: t('org.status.active') },
  { value: 'false', label: t('org.status.inactive') },
];

function PersonOrVacant({ person }: { person: { name: string } | null }) {
  return person ? <>{person.name}</> : <VacantTag />;
}

function ZonesTab() {
  const { t } = useTranslation();
  const canManage = usePermission('org.manage');
  const lp = useListParams();
  const query = useZones(lp.params);
  const [edit, setEdit] = useState<Zone | 'new' | null>(null);

  const columns: AdminColumn<Zone>[] = [
    { key: 'name', title: t('org.field.name'), card: 'title', render: (z) => z.name },
    { key: 'code', title: t('org.field.code'), render: (z) => z.code },
    {
      key: 'head',
      title: t('org.zone.head'),
      render: (z) => <PersonOrVacant person={z.headEmployee} />,
    },
    {
      key: 'regions',
      title: t('org.structure.tab.regions'),
      priority: 2,
      render: (z) => z._count?.regions ?? 0,
    },
    {
      key: 'branches',
      title: t('org.structure.tab.branches'),
      priority: 2,
      render: (z) => z._count?.branches ?? 0,
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (z) => <ActiveChip active={z.isActive} />,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (z) =>
        canManage && (
          <Space size={0}>
            <Button size="small" type="link" onClick={() => setEdit(z)}>
              {t('org.action.edit')}
            </Button>
            <ActiveToggle row={z} path="/zones" canManage={canManage} />
          </Space>
        ),
    },
  ];
  return (
    <>
      <Toolbar
        search={lp.search}
        onSearch={lp.setSearch}
        canManage={canManage}
        addLabel={t('org.zone.add')}
        onAdd={() => setEdit('new')}
      >
        <Select
          allowClear
          value={lp.filters.isActive}
          onChange={(v) => lp.setFilter('isActive', v)}
          options={activeOptions(t)}
          placeholder={t('org.field.status')}
          aria-label={t('org.field.status')}
          style={{ width: 150 }}
        />
      </Toolbar>
      <AdminTable
        ariaLabel={t('org.structure.tab.zones')}
        query={query}
        columns={columns}
        rowKey={(z) => z.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('org.zone.empty'),
          action:
            !lp.isFiltered && canManage ? (
              <Button type="primary" onClick={() => setEdit('new')}>
                {t('org.zone.add')}
              </Button>
            ) : undefined,
        }}
      />
      <FormDrawer
        open={edit !== null}
        title={edit && edit !== 'new' ? t('org.zone.edit') : t('org.zone.add')}
        onClose={() => setEdit(null)}
      >
        <ZoneForm
          item={edit && edit !== 'new' ? edit : undefined}
          onDone={() => setEdit(null)}
          onCancel={() => setEdit(null)}
        />
      </FormDrawer>
    </>
  );
}

function RegionsTab() {
  const { t } = useTranslation();
  const canManage = usePermission('org.manage');
  const lp = useListParams();
  const zones = useZones({ pageSize: 100 });
  const query = useRegions(lp.params);
  const [edit, setEdit] = useState<Region | 'new' | null>(null);

  const columns: AdminColumn<Region>[] = [
    { key: 'name', title: t('org.field.name'), card: 'title', render: (r) => r.name },
    { key: 'code', title: t('org.field.code'), render: (r) => r.code },
    { key: 'zone', title: t('org.field.zone'), render: (r) => r.zone.name },
    {
      key: 'manager',
      title: t('org.region.manager'),
      priority: 2,
      render: (r) => <PersonOrVacant person={r.managerEmployee} />,
    },
    {
      key: 'branches',
      title: t('org.structure.tab.branches'),
      priority: 2,
      render: (r) => r._count?.branches ?? 0,
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (r) => <ActiveChip active={r.isActive} />,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (r) =>
        canManage && (
          <Space size={0}>
            <Button size="small" type="link" onClick={() => setEdit(r)}>
              {t('org.action.edit')}
            </Button>
            <ActiveToggle row={r} path="/regions" canManage={canManage} />
          </Space>
        ),
    },
  ];
  return (
    <>
      <Toolbar
        search={lp.search}
        onSearch={lp.setSearch}
        canManage={canManage}
        addLabel={t('org.region.add')}
        onAdd={() => setEdit('new')}
      >
        <Select
          allowClear
          value={lp.filters.zoneId}
          onChange={(v) => lp.setFilter('zoneId', v)}
          options={toOptions(zones.data?.data)}
          placeholder={t('org.field.zone')}
          aria-label={t('org.field.zone')}
          style={{ width: 170 }}
        />
        <Select
          allowClear
          value={lp.filters.isActive}
          onChange={(v) => lp.setFilter('isActive', v)}
          options={activeOptions(t)}
          placeholder={t('org.field.status')}
          aria-label={t('org.field.status')}
          style={{ width: 150 }}
        />
      </Toolbar>
      <AdminTable
        ariaLabel={t('org.structure.tab.regions')}
        query={query}
        columns={columns}
        rowKey={(r) => r.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('org.region.empty'),
          action:
            !lp.isFiltered && canManage ? (
              <Button type="primary" onClick={() => setEdit('new')}>
                {t('org.region.add')}
              </Button>
            ) : undefined,
        }}
      />
      <FormDrawer
        open={edit !== null}
        title={edit && edit !== 'new' ? t('org.region.edit') : t('org.region.add')}
        onClose={() => setEdit(null)}
      >
        <RegionForm
          item={edit && edit !== 'new' ? edit : undefined}
          onDone={() => setEdit(null)}
          onCancel={() => setEdit(null)}
        />
      </FormDrawer>
    </>
  );
}

function BranchesTab() {
  const { t } = useTranslation();
  const canManage = usePermission('org.manage');
  const lp = useListParams();
  const zones = useZones({ pageSize: 100 });
  const query = useBranches(lp.params);
  const [edit, setEdit] = useState<Branch | 'new' | null>(null);

  const columns: AdminColumn<Branch>[] = [
    {
      key: 'name',
      title: t('org.field.name'),
      card: 'title',
      render: (b) => <Link to={`/admin/org/branches/${b.id}`}>{b.name}</Link>,
    },
    { key: 'code', title: t('org.field.code'), render: (b) => b.code },
    { key: 'region', title: t('org.field.region'), priority: 2, render: (b) => b.region.name },
    { key: 'zone', title: t('org.field.zone'), priority: 2, render: (b) => b.zone.name },
    {
      key: 'manager',
      title: t('org.branch.manager'),
      priority: 2,
      render: (b) => <PersonOrVacant person={b.managerEmployee} />,
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (b) => <ActiveChip active={b.isActive} />,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (b) => (
        <Space size={0}>
          <Link to={`/admin/org/branches/${b.id}`}>
            <Button size="small" type="link">
              {t('org.action.open')}
            </Button>
          </Link>
          {canManage && (
            <>
              <Button size="small" type="link" onClick={() => setEdit(b)}>
                {t('org.action.edit')}
              </Button>
              <ActiveToggle row={b} path="/branches" canManage={canManage} />
            </>
          )}
        </Space>
      ),
    },
  ];
  return (
    <>
      <Toolbar
        search={lp.search}
        onSearch={lp.setSearch}
        canManage={canManage}
        addLabel={t('org.branch.add')}
        onAdd={() => setEdit('new')}
      >
        <Select
          allowClear
          value={lp.filters.zoneId}
          onChange={(v) => lp.setFilter('zoneId', v)}
          options={toOptions(zones.data?.data)}
          placeholder={t('org.field.zone')}
          aria-label={t('org.field.zone')}
          style={{ width: 170 }}
        />
        <Select
          allowClear
          value={lp.filters.isActive}
          onChange={(v) => lp.setFilter('isActive', v)}
          options={activeOptions(t)}
          placeholder={t('org.field.status')}
          aria-label={t('org.field.status')}
          style={{ width: 150 }}
        />
      </Toolbar>
      <AdminTable
        ariaLabel={t('org.structure.tab.branches')}
        query={query}
        columns={columns}
        rowKey={(b) => b.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('org.branch.empty'),
          action:
            !lp.isFiltered && canManage ? (
              <Button type="primary" onClick={() => setEdit('new')}>
                {t('org.branch.add')}
              </Button>
            ) : undefined,
        }}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
        {t('org.branch.warning_note')}
      </Typography.Paragraph>
      <FormDrawer
        open={edit !== null}
        title={edit && edit !== 'new' ? t('org.branch.edit') : t('org.branch.add')}
        onClose={() => setEdit(null)}
      >
        <BranchForm
          item={edit && edit !== 'new' ? edit : undefined}
          onDone={() => setEdit(null)}
          onCancel={() => setEdit(null)}
        />
      </FormDrawer>
    </>
  );
}
