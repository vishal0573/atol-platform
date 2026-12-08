import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Input, Space, Switch, Tag } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { FormDrawer } from '@/components/FormDrawer';
import { ListToolbar } from '@/components/ListToolbar';
import { useListParams } from '@/hooks/useListParams';
import { ActiveChip } from '@/features/org/ui';
import { OrgChangeHost } from '@/features/org/orgWrite';
import { RoleForm } from './RoleForm';
import { useRoles, type RoleSummary } from './api';

/** W-USR-03: role list (US-M12 role admin). */
export default function RolesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lp = useListParams();
  const [showInactive, setShowInactive] = useState(false);
  const query = useRoles({ ...lp.params, includeInactive: showInactive || undefined });
  const [adding, setAdding] = useState(false);

  const columns: AdminColumn<RoleSummary>[] = [
    {
      key: 'name',
      title: t('org.field.name'),
      card: 'title',
      render: (r) => <Link to={`/admin/roles/${r.id}`}>{r.name}</Link>,
    },
    { key: 'code', title: t('org.field.code'), render: (r) => r.code },
    {
      key: 'scope',
      title: t('access.role.scope'),
      render: (r) => t(`access.scope.${r.dataScope.toLowerCase()}`),
    },
    {
      key: 'perms',
      title: t('access.role.permissions'),
      priority: 2,
      render: (r) => r.permissionCount,
    },
    {
      key: 'groups',
      title: t('access.role.field_groups'),
      priority: 2,
      render: (r) => r.fieldGroupCount,
    },
    { key: 'users', title: t('access.role.users'), priority: 2, render: (r) => r.userCount },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (r) => (
        <Space size={4} wrap>
          {r.isSystem && <Tag style={{ marginInlineEnd: 0 }}>{t('access.role.system')}</Tag>}
          <ActiveChip active={r.isActive} />
        </Space>
      ),
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (r) => (
        <Link to={`/admin/roles/${r.id}`}>
          <Button size="small" type="link">
            {t('org.action.edit')}
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <PageContainer title={t('access.roles.title')}>
      <ListToolbar
        action={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            {t('access.roles.add')}
          </Button>
        }
      >
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('org.search_placeholder')}
          aria-label={t('org.search_placeholder')}
          style={{ width: 240 }}
        />
        <Space>
          <Switch id="show-inactive-roles" checked={showInactive} onChange={setShowInactive} />
          <label htmlFor="show-inactive-roles">{t('access.roles.show_inactive')}</label>
        </Space>
      </ListToolbar>
      <AdminTable
        ariaLabel={t('access.roles.title')}
        query={query}
        columns={columns}
        rowKey={(r) => r.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        onRowClick={(r) => navigate(`/admin/roles/${r.id}`)}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('access.roles.empty'),
        }}
      />
      <FormDrawer open={adding} title={t('access.roles.add')} onClose={() => setAdding(false)}>
        <RoleForm
          onSaved={(r) => navigate(`/admin/roles/${r.id}`)}
          onSent={() => setAdding(false)}
          onCancel={() => setAdding(false)}
        />
      </FormDrawer>
      <OrgChangeHost />
    </PageContainer>
  );
}
