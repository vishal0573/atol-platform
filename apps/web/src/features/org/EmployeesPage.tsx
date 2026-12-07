import { PlusOutlined } from '@ant-design/icons';
import { employeesOwnRecordOnly } from '@atol/shared';
import { useAuthStore } from '@/stores/authStore';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Input, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { StatusChip } from '@/components/StatusChip';
import { ListToolbar } from '@/components/ListToolbar';
import { useListParams } from '@/hooks/useListParams';
import { usePermission } from '@/hooks/usePermission';
import { useBranches, useEmployees, useVerticals, type Employee } from './api';
import { formatPhone } from './formUtils';
import { toOptions } from './ui';

/** W-USR-01 / W-ORG-04: employee register. */
export default function EmployeesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const hasManage = usePermission('employees.manage');
  const ownOnly = useAuthStore((s) =>
    employeesOwnRecordOnly((s.me?.roles ?? []).map((r) => r.code)),
  );
  // CMO / CFO may change their own record through the API only (doc 03 "S"); the screens stay read-only
  const canManage = hasManage && !ownOnly;
  const lp = useListParams();
  const verticals = useVerticals();
  const branches = useBranches({ pageSize: 100 });
  const query = useEmployees(lp.params);

  const columns: AdminColumn<Employee>[] = [
    {
      key: 'name',
      title: t('org.field.name'),
      card: 'title',
      render: (e) => <Link to={`/admin/employees/${e.id}`}>{e.name}</Link>,
    },
    {
      key: 'code',
      title: t('org.employee.code'),
      priority: 2,
      render: (e) => e.code ?? t('common.dash'),
    },
    {
      key: 'designation',
      title: t('org.employee.designation'),
      render: (e) => `${e.designation.name} (${e.level.rank})`,
    },
    {
      key: 'vertical',
      title: t('org.employee.vertical'),
      priority: 2,
      render: (e) => e.vertical.name,
    },
    {
      key: 'branch',
      title: t('org.field.branch'),
      priority: 2,
      render: (e) => e.homeBranch?.name ?? t('common.dash'),
    },
    {
      key: 'manager',
      title: t('org.employee.manager'),
      priority: 3,
      render: (e) => e.manager?.name ?? t('common.dash'),
    },
    {
      key: 'mobile',
      title: t('org.employee.mobile'),
      priority: 3,
      render: (e) => formatPhone(e.mobile),
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (e) => <StatusChip entity="employee" status={e.status.toLowerCase() as 'active'} />,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (e) => (
        <Link to={`/admin/employees/${e.id}`}>
          <Button size="small" type="link">
            {t(canManage ? 'org.action.edit' : 'org.action.open')}
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <PageContainer title={t('org.employee.title')}>
      <ListToolbar
        action={
          canManage ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => navigate('/admin/employees/new')}
            >
              {t('org.employee.add')}
            </Button>
          ) : undefined
        }
      >
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('org.employee.search_placeholder')}
          aria-label={t('org.employee.search_placeholder')}
          style={{ width: 260 }}
        />
        <Select
          allowClear
          value={lp.filters.branchId}
          onChange={(v) => lp.setFilter('branchId', v)}
          showSearch
          optionFilterProp="label"
          options={toOptions(branches.data?.data, true)}
          placeholder={t('org.field.branch')}
          aria-label={t('org.field.branch')}
          style={{ width: 190 }}
        />
        <Select
          allowClear
          value={lp.filters.verticalId}
          onChange={(v) => lp.setFilter('verticalId', v)}
          options={toOptions(verticals.data)}
          placeholder={t('org.employee.vertical')}
          aria-label={t('org.employee.vertical')}
          style={{ width: 160 }}
        />
        <Select
          allowClear
          value={lp.filters.status}
          onChange={(v) => lp.setFilter('status', v)}
          options={(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'EXITED'] as const).map((s) => ({
            value: s,
            label: t(`status.employee.${s.toLowerCase()}`),
          }))}
          placeholder={t('org.field.status')}
          aria-label={t('org.field.status')}
          style={{ width: 190 }}
        />
      </ListToolbar>
      <AdminTable
        ariaLabel={t('org.employee.title')}
        query={query}
        columns={columns}
        rowKey={(e) => e.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        onRowClick={(e) => navigate(`/admin/employees/${e.id}`)}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('org.employee.empty'),
          action:
            !lp.isFiltered && canManage ? (
              <Button type="primary" onClick={() => navigate('/admin/employees/new')}>
                {t('org.employee.add')}
              </Button>
            ) : undefined,
        }}
      />
    </PageContainer>
  );
}
