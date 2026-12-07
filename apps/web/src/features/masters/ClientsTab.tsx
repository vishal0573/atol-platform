import { PlusOutlined } from '@ant-design/icons';
import { RecordHistoryButton } from '@/features/audit/RecordHistory';
import { Button, Divider, Space, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatInr } from '@atol/shared';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import type { Client } from './api';
import { ClientContacts } from './ClientContacts';
import { ClientForm } from './ClientForm';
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

export default function ClientsTab() {
  const { t } = useTranslation();
  const canManage = usePermission('clients.manage');
  const list = useListParams(['q', 'isActive']);
  const query = useMasterList<Client>('/clients', list);
  const toggle = useToggleActive('/clients');
  const [drawer, setDrawer] = useState<{ editing: Client | null } | null>(null);
  // Outstanding is a confidential field: shown only when the API sends it for this role.
  const showOutstanding = (query.data?.data ?? []).some((c) => c.outstandingPaise != null);

  const columns: MasterColumn<Client>[] = [
    {
      key: 'name',
      title: t('masters.client.field.name'),
      priority: 1,
      render: (r) => <Typography.Text strong>{r.name}</Typography.Text>,
    },
    {
      key: 'code',
      title: t('masters.client.field.code'),
      priority: 2,
      render: (r) => r.code ?? t('common.dash'),
    },
    {
      key: 'city',
      title: t('masters.client.field.city'),
      priority: 2,
      render: (r) => r.city?.name ?? t('common.dash'),
    },
    {
      key: 'owner',
      title: t('masters.client.field.owner'),
      priority: 2,
      render: (r) => r.accountOwner?.name ?? t('common.dash'),
    },
    {
      key: 'gstin',
      title: t('masters.client.field.gstin'),
      priority: 3,
      render: (r) => r.gstin ?? t('common.dash'),
    },
    ...(showOutstanding
      ? [
          {
            key: 'outstanding',
            title: t('masters.client.field.outstanding'),
            priority: 3 as const,
            render: (r: Client) =>
              r.outstandingPaise == null ? t('common.dash') : formatInr(r.outstandingPaise),
          },
        ]
      : []),
    {
      key: 'status',
      title: t('masters.field.status'),
      priority: 1,
      render: (r) => <ActiveChip active={r.isActive} />,
    },
  ];

  const actions = (r: Client) => (
    <Space wrap>
      <Button size="small" onClick={() => setDrawer({ editing: r })}>
        {t(canManage ? 'masters.action.edit' : 'masters.action.view')}
      </Button>
      {canManage && (
        <Button
          size="small"
          danger={r.isActive}
          loading={toggle.pending}
          onClick={() => toggle.toggle(r, r.name)}
        >
          {t(r.isActive ? 'masters.action.deactivate' : 'masters.action.activate')}
        </Button>
      )}
    </Space>
  );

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
              {t('masters.client.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('masters.client.search_placeholder')}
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
              {t('masters.client.add')}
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
                <Typography.Text type="secondary">
                  {[r.city?.name, r.accountOwner?.name].filter(Boolean).join(' · ') ||
                    t('common.dash')}
                </Typography.Text>
              </Space>
            )}
          />
        )}
      </QueryState>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.client.edit' : 'masters.client.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <>
            {canManage ? (
              <ClientForm
                key={drawer?.editing?.id ?? 'new'}
                editing={drawer?.editing ?? null}
                onDone={(created) => (created ? setDrawer({ editing: created }) : setDrawer(null))}
                setDirty={setDirty}
              />
            ) : (
              <Typography.Paragraph>{drawer?.editing?.name}</Typography.Paragraph>
            )}
            {drawer?.editing && (
              <>
                <Divider />
                <RecordHistoryButton entity="Client" id={drawer.editing.id} />
                <Divider />
                <ClientContacts clientId={drawer.editing.id} />
              </>
            )}
          </>
        )}
      </FormDrawer>
    </>
  );
}
