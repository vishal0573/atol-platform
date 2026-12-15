import { ArrowDownOutlined, ArrowUpOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { Alert, Button, Menu, Select, Skeleton, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { usePermission } from '@/hooks/usePermission';
import type { ListOption, OptionListInfo } from './api';
import { ListOptionForm } from './ListOptionForm';
import {
  ActiveChip,
  ActiveFilter,
  FormDrawer,
  getJson,
  MasterTable,
  SearchBox,
  Toolbar,
  useListParams,
  useMasterList,
  useToggleActive,
  type MasterColumn,
} from './shared';

/** Open lists that only suggest values in a form (free text stays possible). */
const SUGGESTION_LISTS = new Set(['MATERIAL', 'VEHICLE_BODY', 'VEHICLE_AXLE']);

/** Administration > Masters > Lists: every business dropdown in one place (D-114). */
/** Every value of one list in its current order (lists are short; pages of 100 until all are read). */
async function wholeList(listKey: string): Promise<ListOption[]> {
  const out: ListOption[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await api.get<{ data: ListOption[]; meta: { total: number } }>('/list-options', {
      params: { listKey, page, pageSize: 100, sort: 'sortOrder,label' },
    });
    out.push(...res.data.data);
    if (out.length >= res.data.meta.total || res.data.data.length === 0) break;
  }
  return out;
}

/** The new id order after moving `id` one place up (-1) or down (+1); null when it cannot move. */
export function moved(ids: string[], id: string, dir: -1 | 1): string[] | null {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return null;
  const next = [...ids];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

export default function ListOptionsTab() {
  const { t } = useTranslation();
  const bp = useBp();
  const canManage = usePermission('masters.manage');
  const list = useListParams(['list', 'q', 'isActive']);
  const catalogue = useQuery({
    queryKey: ['masters', '/list-options/lists'],
    queryFn: () => getJson<OptionListInfo[]>('/list-options/lists'),
  });
  const lists = catalogue.data ?? [];
  const listKey = list.values.list || lists[0]?.key || '';
  const info = lists.find((l) => l.key === listKey);
  const fixed = info?.kind === 'fixed';
  const query = useMasterList<ListOption>('/list-options', list, {
    listKey,
    sort: 'sortOrder,label',
    list: undefined,
  });
  const toggle = useToggleActive('/list-options');
  const qc = useQueryClient();
  const move = useMutation({
    mutationFn: async (v: { id: string; dir: -1 | 1 }) => {
      const ids = moved(
        (await wholeList(listKey)).map((r) => r.id),
        v.id,
        v.dir,
      );
      if (!ids) return;
      await api.post('/list-options/reorder', { listKey, ids });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['masters'] });
      void qc.invalidateQueries({ queryKey: ['options'] });
    },
    onError: (e) => notify.error(errorMessage(toAppError(e))),
  });
  // moving needs the plain list order, so the arrows hide while a search or status filter is on
  const canMove = canManage && !list.values.q && !list.values.isActive;
  const [drawer, setDrawer] = useState<{ editing: ListOption | null } | null>(null);
  const name = (k: string) => t(`masters.lists.name.${k}`, { defaultValue: k });
  const choose = (k: string) => list.set({ list: k, q: undefined, isActive: undefined });
  const phone = bp === 'xs' || bp === 'sm';

  const picker = catalogue.isPending ? (
    <Skeleton active paragraph={{ rows: 6 }} title={false} />
  ) : catalogue.isError ? (
    <Alert
      type="error"
      showIcon
      message={t('masters.lists.lists_error')}
      action={
        <Button size="small" onClick={() => void catalogue.refetch()}>
          {t('state.error.retry')}
        </Button>
      }
    />
  ) : phone ? (
    <Select
      value={listKey}
      onChange={choose}
      aria-label={t('masters.lists.pick')}
      style={{ width: '100%', marginBottom: 12 }}
      options={lists.map((l) => ({ value: l.key, label: name(l.key) }))}
    />
  ) : (
    <Menu
      mode="inline"
      selectedKeys={[listKey]}
      onClick={(e) => choose(e.key)}
      aria-label={t('masters.lists.pick')}
      style={{ borderInlineEnd: 0 }}
      items={lists.map((l) => ({
        key: l.key,
        label: (
          <Space style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>{name(l.key)}</span>
            <Typography.Text type="secondary">{l.active}</Typography.Text>
          </Space>
        ),
      }))}
    />
  );

  const columns: MasterColumn<ListOption>[] = [
    { key: 'label', title: t('masters.lists.field.label_en'), priority: 1, render: (r) => r.label },
    {
      key: 'labelHi',
      title: t('masters.lists.field.label_hi'),
      priority: 1,
      render: (r) => <span lang="hi">{r.labelHi ?? t('common.dash')}</span>,
    },
    {
      key: 'code',
      title: t('masters.lists.field.code'),
      priority: 2,
      render: (r) => (
        <Space size={4} wrap>
          <Typography.Text code>{r.code}</Typography.Text>
          {r.isSystem && !fixed && <Tag>{t('masters.lists.built_in')}</Tag>}
        </Space>
      ),
    },
    {
      key: 'order',
      title: t('masters.lists.field.order'),
      priority: 2,
      render: (r) => r.sortOrder,
    },
    {
      key: 'status',
      title: t('masters.field.status'),
      priority: 1,
      render: (r) => <ActiveChip active={r.isActive} />,
    },
  ];

  const actions = (r: ListOption) =>
    canManage ? (
      <Space wrap>
        {canMove && (
          <Space.Compact>
            <Button
              size="small"
              icon={<ArrowUpOutlined />}
              disabled={move.isPending}
              onClick={() => move.mutate({ id: r.id, dir: -1 })}
              aria-label={t('masters.lists.move_up', { name: r.label })}
            />
            <Button
              size="small"
              icon={<ArrowDownOutlined />}
              disabled={move.isPending}
              onClick={() => move.mutate({ id: r.id, dir: 1 })}
              aria-label={t('masters.lists.move_down', { name: r.label })}
            />
          </Space.Compact>
        )}
        <Button size="small" onClick={() => setDrawer({ editing: r })}>
          {t('masters.action.edit')}
        </Button>
        {!fixed && (
          <Button
            size="small"
            danger={r.isActive}
            loading={toggle.pending}
            onClick={() => toggle.toggle(r, r.label)}
          >
            {t(r.isActive ? 'masters.action.deactivate' : 'masters.action.activate')}
          </Button>
        )}
      </Space>
    ) : null;

  const addButton = canManage && !fixed && listKey && (
    <Button
      type="primary"
      icon={<PlusOutlined />}
      block
      onClick={() => setDrawer({ editing: null })}
    >
      {t('masters.lists.add')}
    </Button>
  );

  const body = (
    <div style={{ minWidth: 0, flex: 1 }}>
      {info && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={t(
            fixed
              ? 'masters.lists.fixed_note'
              : SUGGESTION_LISTS.has(listKey)
                ? 'masters.lists.suggest_note'
                : 'masters.lists.open_note',
          )}
        />
      )}
      <Toolbar action={addButton}>
        <SearchBox
          value={list.values.q ?? ''}
          onChange={(q) => list.set({ q })}
          placeholder={t('masters.lists.search_placeholder')}
        />
        {!fixed && (
          <ActiveFilter
            value={list.values.isActive ?? ''}
            onChange={(v) => list.set({ isActive: v })}
          />
        )}
      </Toolbar>
      {listKey && (
        <QueryState
          query={query}
          isEmpty={(d) => d.data.length === 0}
          empty={{
            filtered: !!(list.values.q || list.values.isActive),
            onClearFilters: () => list.set({ q: undefined, isActive: undefined }),
            action: canManage && !fixed && !list.values.q && (
              <Button type="primary" onClick={() => setDrawer({ editing: null })}>
                {t('masters.lists.add')}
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
                    <Typography.Text strong>{r.label}</Typography.Text>
                    <ActiveChip active={r.isActive} />
                  </Space>
                  <Typography.Text type="secondary" lang="hi">
                    {r.labelHi ?? t('common.dash')}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {r.code} · {t('masters.lists.field.order')} {r.sortOrder}
                  </Typography.Text>
                </Space>
              )}
            />
          )}
        </QueryState>
      )}
    </div>
  );

  return (
    <>
      {phone ? (
        <>
          {picker}
          {body}
        </>
      ) : (
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
          <div style={{ width: 260, flexShrink: 0 }}>{picker}</div>
          {body}
        </div>
      )}
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'masters.lists.edit' : 'masters.lists.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <ListOptionForm
            listKey={listKey}
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
