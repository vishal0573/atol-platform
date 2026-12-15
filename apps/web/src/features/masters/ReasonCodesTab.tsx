import { PlusOutlined } from '@ant-design/icons';
import { Button, Select, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { useOptionLabel, useOptions } from '@/hooks/useOptions';
import type { ReasonCode } from './api';
import { ReasonCodeForm } from './ReasonCodeForm';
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

export default function ReasonCodesTab() {
  const { t } = useTranslation();
  const typeOptions = useOptions('REASON_TYPE');
  const typeLabel = useOptionLabel('REASON_TYPE');
  const canManage = usePermission('masters.manage');
  const list = useListParams(['q', 'type', 'isActive']);
  const query = useMasterList<ReasonCode>('/reason-codes', list);
  const toggle = useToggleActive('/reason-codes');
  const [drawer, setDrawer] = useState<{ editing: ReasonCode | null } | null>(null);

  const typeTag = (r: ReasonCode) => <Tag>{typeLabel(r.type)}</Tag>;
  const columns: MasterColumn<ReasonCode>[] = [
    { key: 'type', title: t('masters.reason.field.type'), priority: 1, render: typeTag },
    {
      key: 'code',
      title: t('masters.reason.field.code'),
      priority: 2,
      render: (r) => <Typography.Text code>{r.code}</Typography.Text>,
    },
    {
      key: 'label',
      title: t('masters.reason.field.label_en'),
      priority: 1,
      render: (r) => r.label,
    },
    {
      key: 'labelHi',
      title: t('masters.reason.field.label_hi'),
      priority: 1,
      render: (r) => <span lang="hi">{r.labelHi ?? t('common.dash')}</span>,
    },
    {
      key: 'status',
      title: t('masters.field.status'),
      priority: 1,
      render: (r) => <ActiveChip active={r.isActive} />,
    },
  ];

  const actions = (r: ReasonCode) =>
    canManage ? (
      <Space wrap>
        <Button size="small" onClick={() => setDrawer({ editing: r })}>
          {t('masters.action.edit')}
        </Button>
        <Button
          size="small"
          danger={r.isActive}
          loading={toggle.pending}
          onClick={() => toggle.toggle(r, r.label)}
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
              {t('masters.reason.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('masters.reason.search_placeholder')}
        />
        <Select
          allowClear
          value={list.values.type || undefined}
          onChange={(v) => list.set({ type: v })}
          placeholder={t('masters.reason.field.type')}
          aria-label={t('masters.reason.field.type')}
          options={typeOptions}
          style={{ width: 200 }}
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
              {t('masters.reason.add')}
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
                  {typeTag(r)}
                  <ActiveChip active={r.isActive} />
                </Space>
                <Typography.Text strong>{r.label}</Typography.Text>
                <Typography.Text type="secondary" lang="hi">
                  {r.labelHi ?? t('common.dash')}
                </Typography.Text>
              </Space>
            )}
          />
        )}
      </QueryState>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.reason.edit' : 'masters.reason.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <ReasonCodeForm
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
