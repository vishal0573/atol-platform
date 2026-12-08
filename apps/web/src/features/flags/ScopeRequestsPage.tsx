import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import { App, Button, Input, Select, Tag, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { ListToolbar } from '@/components/ListToolbar';
import { ExportButton } from '@/features/registers/ExportButton';
import { FormDrawer, useDebounced, useListParams } from '@/features/masters/shared';
import { formatDate } from '@/lib/dates';
import {
  closeScopeRequest,
  createScopeRequest,
  downloadScopeRequests,
  useScopeRequests,
  type ScopeRequest,
} from './api';

const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(3, vmsg('val.min_length', { n: 3 }))
    .max(150, vmsg('val.max_length', { n: 150 })),
  description: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(10, vmsg('val.min_length', { n: 10 }))
    .max(4000, vmsg('val.max_length', { n: 4000 })),
});
type Values = z.input<typeof schema>;

function RaiseForm({ onDone, setDirty }: { onDone: () => void; setDirty: (d: boolean) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const form = useZodForm(schema, { title: '', description: '' });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  // The Form disables the submit button while the request runs, so a double tap sends one request.
  const onSubmit = async (v: z.output<typeof schema>) => {
    await createScopeRequest(v);
    await qc.invalidateQueries({ queryKey: ['scope-requests'] });
    notify.success(t('scope.toast.raised'));
    onDone();
  };
  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="scope-request"
      guardUnsaved={false}
      submitLabel={t('common.button.submit')}
      submittingLabel={t('common.button.submit')}
    >
      <FormField<Values> name="title" label={t('scope.field.title')} />
      <FormField<Values>
        name="description"
        label={t('scope.field.description')}
        render={(f, _invalid, id) => (
          <Input.TextArea {...f} value={f.value as string} id={id} rows={6} maxLength={4100} />
        )}
      />
    </Form>
  );
}

/** Requests for new scope outside the signed agreement (US-M16-10): raise, list, export for the project team, close. */
export default function ScopeRequestsPage() {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const list = useListParams(['q', 'status']);
  const [search, setSearch] = useState(list.values['q'] ?? '');
  const q = useDebounced(search.trim());
  useEffect(() => {
    if (q !== (list.values['q'] ?? '')) list.set({ q: q || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const status = (list.values['status'] || undefined) as 'OPEN' | 'CLOSED' | undefined;
  const filters = { q: list.values['q'] || undefined, status };
  const query = useScopeRequests({ page: list.page, pageSize: list.pageSize, ...filters });
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);

  const askClose = (r: ScopeRequest) => {
    let note = '';
    modal.confirm({
      title: t('scope.close_title'),
      content: (
        <Input.TextArea
          rows={3}
          maxLength={300}
          aria-label={t('scope.close_note')}
          placeholder={t('scope.close_note')}
          onChange={(e) => (note = e.target.value)}
        />
      ),
      okText: t('scope.close_ok'),
      cancelText: t('common.button.cancel'),
      onOk: async () => {
        setClosing(r.id);
        try {
          await closeScopeRequest(r.id, note.trim() || undefined);
          await qc.invalidateQueries({ queryKey: ['scope-requests'] });
          notify.success(t('scope.toast.closed'));
        } finally {
          setClosing(null);
        }
      },
    });
  };

  const columns: AdminColumn<ScopeRequest>[] = [
    { key: 'number', title: t('scope.col.number'), width: 70, render: (r) => `#${r.number}` },
    {
      key: 'title',
      title: t('scope.col.title'),
      card: 'title',
      render: (r) => (
        <div>
          <Typography.Text strong>{r.title}</Typography.Text>
          <Typography.Paragraph
            type="secondary"
            style={{ margin: 0 }}
            ellipsis={{ rows: 2, expandable: true, symbol: '...' }}
          >
            {r.description}
          </Typography.Paragraph>
        </div>
      ),
    },
    {
      key: 'requester',
      title: t('scope.col.requester'),
      priority: 2,
      render: (r) => r.requesterName,
    },
    {
      key: 'date',
      title: t('scope.col.date'),
      priority: 2,
      render: (r) => formatDate(r.createdAt),
    },
    {
      key: 'status',
      title: t('scope.col.status'),
      card: 'badge',
      render: (r) => (
        <Tag color={r.status === 'OPEN' ? 'blue' : 'default'}>{t(`scope.status.${r.status}`)}</Tag>
      ),
    },
    {
      key: 'actions',
      title: t('scope.col.actions'),
      card: 'actions',
      render: (r) =>
        r.status === 'OPEN' ? (
          <Button size="small" loading={closing === r.id} onClick={() => askClose(r)}>
            {t('scope.close')}
          </Button>
        ) : null,
    },
  ];

  return (
    <PageContainer title={t('scope.title')} content={t('scope.intro')}>
      <ListToolbar
        action={
          <>
            <ExportButton
              formats={['xlsx']}
              run={(_f, onProgress) => downloadScopeRequests(filters, onProgress)}
              disabled={query.isPending || query.isError}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
              {t('scope.raise')}
            </Button>
          </>
        }
      >
        <Input.Search
          allowClear
          style={{ width: 280 }}
          aria-label={t('scope.filter.search')}
          placeholder={t('scope.filter.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          allowClear
          style={{ width: 160 }}
          aria-label={t('scope.filter.status')}
          placeholder={t('scope.filter.status')}
          value={status}
          options={(['OPEN', 'CLOSED'] as const).map((s) => ({
            value: s,
            label: t(`scope.status.${s}`),
          }))}
          onChange={(v) => list.set({ status: v })}
        />
      </ListToolbar>
      <AdminTable
        query={query}
        columns={columns}
        rowKey={(r) => r.id}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ariaLabel={t('scope.title')}
        empty={
          list.filtered
            ? { filtered: true, title: t('scope.none_found'), onClearFilters: list.clear }
            : {
                title: t('scope.empty.title'),
                action: <Typography.Text type="secondary">{t('scope.empty.body')}</Typography.Text>,
              }
        }
      />
      <FormDrawer open={open} title={t('scope.form_title')} onClose={() => setOpen(false)}>
        {(setDirty) => <RaiseForm setDirty={setDirty} onDone={() => setOpen(false)} />}
      </FormDrawer>
    </PageContainer>
  );
}
