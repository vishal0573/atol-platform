import { PlusOutlined } from '@ant-design/icons';
import { Button, Select, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { useOptions } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import type { Location } from './api';
import { LocationForm } from './LocationForm';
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

export default function LocationsTab() {
  const { t } = useTranslation();
  const stateOptions = useOptions('STATE', { value: 'name' });
  const canManage = usePermission('masters.manage');
  const list = useListParams(['q', 'state', 'isActive']);
  const query = useMasterList<Location>('/locations', list);
  const toggle = useToggleActive('/locations');
  const [drawer, setDrawer] = useState<{ editing: Location | null } | null>(null);

  const columns: MasterColumn<Location>[] = [
    {
      key: 'name',
      title: t('masters.location.field.name'),
      priority: 1,
      render: (r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{r.name}</Typography.Text>
          {r.matchedAlias && (
            <Typography.Text type="secondary">
              {t('masters.location.matched_alias', { alias: r.matchedAlias })}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    { key: 'state', title: t('masters.location.field.state'), priority: 1, render: (r) => r.state },
    {
      key: 'district',
      title: t('masters.location.field.district'),
      priority: 2,
      render: (r) => r.district ?? t('common.dash'),
    },
    {
      key: 'pin',
      title: t('masters.location.field.pin'),
      priority: 2,
      render: (r) => r.pin ?? t('common.dash'),
    },
    {
      key: 'aliases',
      title: t('masters.location.field.aliases'),
      priority: 3,
      render: (r) =>
        r.aliases.length ? (
          <Space size={[4, 4]} wrap>
            {r.aliases.slice(0, 4).map((a) => (
              <Tag key={a}>{a}</Tag>
            ))}
            {r.aliases.length > 4 && <Tag>+{r.aliases.length - 4}</Tag>}
          </Space>
        ) : (
          t('common.dash')
        ),
    },
    {
      key: 'status',
      title: t('masters.field.status'),
      priority: 1,
      render: (r) => <ActiveChip active={r.isActive} />,
    },
  ];

  const actions = (r: Location) =>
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
              {t('masters.location.add')}
            </Button>
          )
        }
      >
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('masters.location.search_placeholder')}
        />
        <Select
          allowClear
          showSearch
          value={list.values.state || undefined}
          onChange={(v) => list.set({ state: v })}
          placeholder={t('masters.location.field.state')}
          aria-label={t('masters.location.field.state')}
          options={stateOptions}
          optionFilterProp="label"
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
              {t('masters.location.add')}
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
                  {[r.district, r.state, r.pin].filter(Boolean).join(', ')}
                </Typography.Text>
                {r.matchedAlias && (
                  <Typography.Text type="secondary">
                    {t('masters.location.matched_alias', { alias: r.matchedAlias })}
                  </Typography.Text>
                )}
              </Space>
            )}
          />
        )}
      </QueryState>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.location.edit' : 'masters.location.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <LocationForm
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
