import { PageContainer } from '@ant-design/pro-components';
import { Input, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { useListParams } from '@/hooks/useListParams';
import { ActiveChip } from '@/features/org/ui';
import { useUsers, type UserListRow } from './api';
import { formatMobile } from '@/lib/phone';

/** User directory: search by name, email or mobile, then open a person's roles and devices (ATOL-209/210). */
export default function UserAccessLookupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lp = useListParams();
  const query = useUsers(lp.params);

  const columns: AdminColumn<UserListRow>[] = [
    {
      key: 'name',
      title: t('org.field.name'),
      card: 'title',
      render: (u) => <Link to={`/admin/user-access/${u.id}`}>{u.name}</Link>,
    },
    {
      key: 'email',
      title: t('access.user.email'),
      render: (u) => u.email ?? t('common.dash'),
    },
    { key: 'mobile', title: t('org.employee.mobile'), render: (u) => formatMobile(u.mobile) },
    {
      key: 'type',
      title: t('access.user.type'),
      priority: 2,
      render: (u) => t(`access.user.type_${u.type.toLowerCase()}`),
    },
    {
      key: 'roles',
      title: t('access.user.tab_roles'),
      priority: 2,
      render: (u) =>
        u.roles.length ? (
          <Space size={4} wrap>
            {u.roles.map((r) => (
              <Tag key={r.code} style={{ marginInlineEnd: 0 }}>
                {r.name}
              </Tag>
            ))}
          </Space>
        ) : (
          <Typography.Text type="secondary">{t('access.user.no_roles')}</Typography.Text>
        ),
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (u) => <ActiveChip active={u.active} />,
    },
  ];

  return (
    <PageContainer title={t('access.user.lookup_title')}>
      <ListToolbar>
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('access.user.search_placeholder')}
          aria-label={t('access.user.search_placeholder')}
          style={{ width: 320 }}
        />
      </ListToolbar>
      <AdminTable
        ariaLabel={t('access.user.lookup_title')}
        query={query}
        columns={columns}
        rowKey={(u) => u.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        onRowClick={(u) => navigate(`/admin/user-access/${u.id}`)}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('access.user.empty'),
        }}
      />
    </PageContainer>
  );
}
