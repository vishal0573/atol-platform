import { ProTable, type ProColumns } from '@ant-design/pro-components';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Drawer, Input, List, Select, Space, Spin } from 'antd';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { useIdempotencyKey } from '@/api/idempotency';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { vmsg } from '@/components/Form';
import { ListToolbar } from '@/components/ListToolbar';
import { StatusChip } from '@/components/StatusChip';
import i18n from '@/i18n';
import { useBp } from '@/hooks/useBp';
import { optionKeys } from '@/hooks/useOptions';
import { fetchPage, type ListParams, type Location, type Page } from './api';

// ------------------------------------------------------------------ list params in the URL

export interface ListState {
  page: number;
  pageSize: number;
  values: Record<string, string>;
  set: (patch: Record<string, string | undefined>) => void;
  setPage: (page: number, pageSize: number) => void;
  clear: () => void;
  /** Any filter or search active (drives the "no results" empty state). */
  filtered: boolean;
}

/** Search, filters and paging live in the URL so a list can be shared and survives a refresh. */
export function useListParams(keys: string[]): ListState {
  const [sp, setSp] = useSearchParams();
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = [10, 25, 50, 100].includes(Number(sp.get('pageSize')))
    ? Number(sp.get('pageSize'))
    : 25;
  const keyList = keys.join(',');
  const values = useMemo(
    () => Object.fromEntries(keyList.split(',').map((k) => [k, sp.get(k) ?? ''])),
    [sp, keyList],
  );
  const set = useCallback(
    (patch: Record<string, string | undefined>) =>
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v) next.set(k, v);
            else next.delete(k);
          }
          next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setSp],
  );
  const setPage = useCallback(
    (p: number, size: number) =>
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('page', String(p));
          next.set('pageSize', String(size));
          return next;
        },
        { replace: true },
      ),
    [setSp],
  );
  const clear = useCallback(() => setSp({}, { replace: true }), [setSp]);
  return {
    page,
    pageSize,
    values,
    set,
    setPage,
    clear,
    filtered: Object.values(values).some(Boolean),
  };
}

/** Debounce a fast-changing value (search boxes). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

// ------------------------------------------------------------------ table / card list

export interface MasterColumn<T> {
  key: string;
  title: ReactNode;
  /** 1 = always, 2 = from md, 3 = from lg (design 08 s1.4). */
  priority: 1 | 2 | 3;
  render: (row: T) => ReactNode;
  width?: number;
}

const PRIORITY_BY_BP = { xs: 0, sm: 1, md: 2, lg: 3, xl: 3 } as const;

export interface MasterTableProps<T extends { id: string }> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number, pageSize: number) => void;
  columns: MasterColumn<T>[];
  /** Phone layout: one card per row (design 08 s1.4). */
  renderCard: (row: T) => ReactNode;
  actions: (row: T) => ReactNode;
  loading?: boolean;
  actionsTitle: ReactNode;
}

export function MasterTable<T extends { id: string }>({
  rows,
  total,
  page,
  pageSize,
  onPageChange,
  columns,
  renderCard,
  actions,
  loading,
  actionsTitle,
}: MasterTableProps<T>) {
  const bp = useBp();
  const maxPriority = PRIORITY_BY_BP[bp];

  if (bp === 'xs') {
    return (
      <List
        loading={loading}
        dataSource={rows}
        split={false}
        pagination={{
          current: page,
          pageSize,
          total,
          simple: true,
          showSizeChanger: false,
          onChange: (p) => onPageChange(p, pageSize),
        }}
        renderItem={(row) => (
          <List.Item style={{ padding: '6px 0' }}>
            <Card size="small" style={{ width: '100%' }} data-testid="master-card">
              {renderCard(row)}
              <div style={{ marginTop: 8 }}>{actions(row)}</div>
            </Card>
          </List.Item>
        )}
      />
    );
  }

  const cols: ProColumns<T>[] = [
    ...columns
      .filter((c) => c.priority <= Math.max(maxPriority, 1))
      .map<ProColumns<T>>((c) => ({
        key: c.key,
        title: c.title,
        width: c.width,
        render: (_d, row) => c.render(row),
      })),
    {
      key: '__actions',
      title: actionsTitle,
      fixed: 'right',
      width: 200,
      render: (_d, row) => actions(row),
    },
  ];
  return (
    <ProTable<T>
      rowKey="id"
      columns={cols}
      dataSource={rows}
      loading={loading}
      search={false}
      options={false}
      toolBarRender={false}
      scroll={{ x: 'max-content' }}
      pagination={{
        current: page,
        pageSize,
        total,
        showSizeChanger: true,
        pageSizeOptions: [10, 25, 50, 100],
        onChange: onPageChange,
      }}
    />
  );
}

/** Active / inactive chip from the master status table (colour + icon + label, never colour alone). */
export function ActiveChip({ active }: { active: boolean }) {
  return <StatusChip entity="employee" status={active ? 'active' : 'inactive'} />;
}

// ------------------------------------------------------------------ drawer for add / edit

/** 560 on lg+, 480 on md, full screen on sm and xs (design 08 s1.2). */
export function useDrawerWidth(): number | string {
  const bp = useBp();
  if (bp === 'xs' || bp === 'sm') return '100%';
  return bp === 'md' ? 480 : 560;
}

export interface FormDrawerProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  /** Receives `setDirty` so closing with unsaved edits asks first. */
  children: (setDirty: (dirty: boolean) => void) => ReactNode;
}

export function FormDrawer({ open, title, onClose, children }: FormDrawerProps) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const width = useDrawerWidth();
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!open) setDirty(false);
  }, [open]);

  const requestClose = () => {
    if (!dirty) return onClose();
    modal.confirm({
      title: t('val.unsaved'),
      okText: t('common.button.leave'),
      cancelText: t('common.button.cancel'),
      onOk: onClose,
    });
  };
  return (
    <Drawer
      open={open}
      title={title}
      width={width}
      onClose={requestClose}
      destroyOnHidden
      maskClosable={!dirty}
    >
      {open ? children(setDirty) : null}
    </Drawer>
  );
}

// ------------------------------------------------------------------ SIMILAR_EXISTS confirm

/**
 * Runs `send(false)`; when the API answers 409 SIMILAR_EXISTS asks the user to confirm and calls
 * `send(true)` (the caller adds `confirmSimilar` / `confirmDuplicate` to the body). Resolves
 * `undefined` when the user backs out, so the caller keeps the form open.
 */
export function useSimilarConfirm() {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  return useCallback(
    async <R,>(send: (confirm: boolean) => Promise<R>): Promise<R | undefined> => {
      try {
        return await send(false);
      } catch (e) {
        const err = toAppError(e);
        if (err.code !== 'SIMILAR_EXISTS') throw e;
        const proceed = await new Promise<boolean>((resolve) => {
          modal.confirm({
            title: t('masters.similar.title'),
            content:
              typeof err.params['existing'] === 'string'
                ? t('masters.similar.body', { existing: err.params['existing'] })
                : (err.detail ?? t('err.similar_exists')),
            okText: t('masters.similar.create_anyway'),
            cancelText: t('masters.similar.go_back'),
            onOk: () => resolve(true),
            onCancel: () => resolve(false),
          });
        });
        return proceed ? send(true) : undefined;
      }
    },
    [modal, t],
  );
}

// ------------------------------------------------------------------ location picker (fuzzy)

export interface LocationSelectProps {
  value?: string | string[] | null;
  onChange?: (v: string | string[] | undefined) => void;
  onBlur?: () => void;
  id?: string;
  multiple?: boolean;
  maxCount?: number;
  invalid?: boolean;
  disabled?: boolean;
  /** Option seeded from the record being edited, so its label shows before any search. */
  seed?: { id: string; name: string; state: string }[];
  /** Skip these ids (an origin cannot also be its own destination). */
  exclude?: string[];
  /** Accessible name (screen readers, Playwright getByRole) when no visible label is bound to `id`. */
  ariaLabel?: string;
}

/** Server-side fuzzy search over names and aliases (GET /locations?q=): "Bangalore" finds Bengaluru. */
export function LocationSelect({
  value,
  onChange,
  onBlur,
  id,
  multiple,
  maxCount,
  invalid,
  disabled,
  seed = [],
  exclude = [],
  ariaLabel,
}: LocationSelectProps) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const res = useQuery({
    queryKey: ['masters', 'location-options', q],
    queryFn: () => fetchPage<Location>('/lookups/locations', { q, isActive: true, pageSize: 20 }),
    placeholderData: (prev) => prev,
    staleTime: 60_000,
    meta: { silent: true },
  });
  const options = useMemo(() => {
    const map = new Map<string, { value: string; label: string }>();
    const add = (l: { id: string; name: string; state: string; matchedAlias?: string | null }) =>
      map.set(l.id, {
        value: l.id,
        label: `${l.name}${l.state ? `, ${l.state}` : ''}${l.matchedAlias ? ` (${l.matchedAlias})` : ''}`,
      });
    seed.forEach(add);
    (res.data?.data ?? []).forEach(add);
    return [...map.values()].filter((o) => !exclude.includes(o.value));
  }, [res.data, seed, exclude]);

  return (
    <Select
      id={id}
      aria-label={ariaLabel}
      showSearch
      allowClear
      mode={multiple ? 'multiple' : undefined}
      maxCount={maxCount}
      value={(value ?? undefined) as string | string[] | undefined}
      onChange={(v) => onChange?.(v as string | string[] | undefined)}
      onBlur={onBlur}
      onSearch={setText}
      filterOption={false}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isFetching}
      options={options}
      placeholder={t('masters.location.search_placeholder')}
      notFoundContent={
        res.isFetching ? (
          <Spin size="small" />
        ) : res.isError ? (
          <Space>
            {t('state.error.generic')}
            <Button size="small" type="link" onClick={() => void res.refetch()}>
              {t('state.error.retry')}
            </Button>
          </Space>
        ) : (
          t('state.empty.no_results')
        )
      }
      style={{ width: '100%' }}
    />
  );
}

// ------------------------------------------------------------------ misc helpers

/** "TAMIL NADU" -> "Tamil Nadu" (India Post returns upper case). */
export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[\s(-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}

/** GET with the shared client; kept here so page components stay free of axios details. */
export async function getJson<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  return (await api.get<T>(url, { params })).data;
}

export type { Page };

// ------------------------------------------------------------------ toolbar pieces

/** Debounced search box bound to the `q` URL param. */
export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const [text, setText] = useState(value);
  const debounced = useDebounced(text.trim(), 350);
  useEffect(() => {
    if (debounced !== value) onChange(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  useEffect(() => {
    // cleared from outside (clear filters button)
    if (value === '' && text !== '' && debounced === '') setText('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Input.Search
      allowClear
      value={text}
      onChange={(e) => setText(e.target.value)}
      onSearch={(v) => onChange(v.trim())}
      placeholder={placeholder}
      aria-label={placeholder}
      style={{ width: 280, maxWidth: '100%' }}
    />
  );
}

/** Active / inactive / all filter. */
export function ActiveFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string | undefined) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      value={value || 'all'}
      onChange={(v) => onChange(v === 'all' ? undefined : v)}
      aria-label={t('masters.filter.status')}
      style={{ width: 150 }}
      options={[
        { value: 'all', label: t('masters.filter.status_all') },
        { value: 'true', label: t('status.employee.active') },
        { value: 'false', label: t('status.employee.inactive') },
      ]}
    />
  );
}

/** Row of search + filters with the primary action on the right; full width and stacked on phones. */
export function Toolbar({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <ListToolbar action={action}>{children}</ListToolbar>;
}

// ------------------------------------------------------------------ data hooks

export function useMasterList<T>(path: string, list: ListState, extra: ListParams = {}) {
  return useQuery({
    queryKey: ['masters', path, list.page, list.pageSize, list.values, extra],
    queryFn: () =>
      fetchPage<T>(path, { page: list.page, pageSize: list.pageSize, ...list.values, ...extra }),
    placeholderData: keepPreviousData,
  });
}

/** Confirm, then PATCH isActive. Dependency errors (409 DEPENDENCIES_EXIST) arrive as a toast. */
export function useToggleActive(path: string) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: async (v: { id: string; isActive: boolean }) =>
      (
        await api.patch(
          `${path}/${v.id}`,
          { isActive: v.isActive },
          { headers: { 'Idempotency-Key': crypto.randomUUID() } },
        )
      ).data,
    onSuccess: (_d, v) => {
      notify.success(t(v.isActive ? 'masters.toast.activated' : 'masters.toast.deactivated'));
      void qc.invalidateQueries({ queryKey: ['masters'] });
      void qc.invalidateQueries({ queryKey: optionKeys.all });
    },
  });
  return {
    pending: m.isPending,
    toggle: (row: { id: string; isActive: boolean }, name: string) => {
      const next = !row.isActive;
      modal.confirm({
        title: t(next ? 'masters.confirm.activate_title' : 'masters.confirm.deactivate_title', {
          name,
        }),
        content: t(next ? 'masters.confirm.activate_body' : 'masters.confirm.deactivate_body'),
        okText: t(next ? 'masters.action.activate' : 'masters.action.deactivate'),
        cancelText: t('common.button.cancel'),
        okButtonProps: { danger: !next },
        onOk: () => m.mutateAsync({ id: row.id, isActive: next }).catch(() => undefined),
      });
    },
  };
}

/** POST / PATCH / PUT with a stable Idempotency-Key per payload, then refresh the masters lists. */
export function useMasterSave() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useCallback(
    async <R,>(method: 'post' | 'patch' | 'put', url: string, body: unknown): Promise<R> => {
      const res = await api.request<R>({
        method,
        url,
        data: body,
        headers: { 'Idempotency-Key': idem.keyFor({ method, url, body }) },
      });
      idem.done();
      await qc.invalidateQueries({ queryKey: ['masters'] });
      void qc.invalidateQueries({ queryKey: optionKeys.all });
      return res.data;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc],
  );
}

/**
 * 409 conflicts that name a field (DUPLICATE, ALIAS_TAKEN) are shown under that field, like a 422.
 * Returns true when at least one field error was set.
 */
export function applyConflictErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
): boolean {
  const err = toAppError(error);
  if (err.status !== 409 || err.fieldErrors.length === 0) return false;
  err.fieldErrors.forEach((fe, i) => {
    const field = fe.field.replace(/\[\d+\].*$/, '') as FieldPath<T>;
    const key = `val.${fe.code.toLowerCase()}`;
    const message =
      err.code === 'ALIAS_TAKEN' && err.detail
        ? err.detail
        : vmsg(i18n.exists(key) ? key : 'val.unique', fe.params);
    form.setError(field, { type: 'server', message }, { shouldFocus: i === 0 });
  });
  return true;
}
