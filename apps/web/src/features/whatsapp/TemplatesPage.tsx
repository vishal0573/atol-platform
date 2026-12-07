import {
  CheckCircleOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SendOutlined,
  StopOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { ListToolbar } from '@/components/ListToolbar';
import { StatusChip } from '@/components/StatusChip';
import { useBp } from '@/hooks/useBp';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useListParams } from '@/hooks/useListParams';
import { formatDateTime } from '@/lib/dates';
import { formatMobile } from '@/lib/phone';
import { statusColours } from '@/theme';
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_STATUSES,
  bodyVariables,
  previewTemplate,
  useCostSummary,
  useTemplates,
  useWaStatus,
  waKeys,
  type Template,
  type WaStatus,
} from './api';
import { templateStatusKey } from './TemplatePicker';
import { WaDisabledBanner } from './WhatsAppInboxPage';
import { usePermission } from '@/hooks/usePermission';
import { monthNow } from './MessageLogPage';

const schema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{2,59}$/, 'wa.val.code'),
  language: z.enum(['EN', 'HI'], { errorMap: () => ({ message: 'val.select_required' }) }),
  category: z.enum(TEMPLATE_CATEGORIES, { errorMap: () => ({ message: 'val.select_required' }) }),
  body: z
    .string()
    .trim()
    .min(5, vmsg('val.min_length', { n: 5 }))
    .max(1024, vmsg('val.max_length', { n: 1024 })),
});
type Values = z.input<typeof schema>;

const RATING_UI = {
  GREEN: { colour: 'green', icon: <CheckCircleOutlined /> },
  YELLOW: { colour: 'amber', icon: <WarningOutlined /> },
  RED: { colour: 'red', icon: <StopOutlined /> },
  UNKNOWN: { colour: 'grey', icon: <WarningOutlined /> },
} as const;

/** Connection, quality rating and budget at a glance (ATOL-427). */
function StatusPanel({ status }: { status: WaStatus }) {
  const { t } = useTranslation();
  const canCost = usePermission('comms.cost');
  const cost = useCostSummary(monthNow(), canCost);
  const rating = RATING_UI[status.qualityRating];
  const rc = statusColours[rating.colour];
  const on = status.enabled && status.configured.credentials;
  const oc = statusColours[on ? 'green' : 'amber'];
  const used = cost.data?.budget.usedPercent;
  return (
    <Card size="small" style={{ marginBottom: 16 }} title={t('wa.status.title')}>
      <Descriptions
        size="small"
        column={{ xs: 1, md: 2, xl: 4 }}
        items={[
          {
            key: 'on',
            label: t('wa.status.connection'),
            children: (
              <Tag
                icon={on ? <CheckCircleOutlined /> : <WarningOutlined />}
                style={{ background: oc.tint, borderColor: oc.solid, color: oc.text }}
              >
                {on ? t('wa.status.enabled') : t('wa.status.disabled')}
              </Tag>
            ),
          },
          {
            key: 'q',
            label: t('wa.status.quality'),
            children: (
              <Tag
                icon={rating.icon}
                style={{ background: rc.tint, borderColor: rc.solid, color: rc.text }}
              >
                {t(`wa.status.rating.${status.qualityRating}`)}
              </Tag>
            ),
          },
          {
            key: 'tier',
            label: t('wa.status.tier'),
            children: status.messagingTier ?? t('common.dash'),
          },
          {
            key: 'phone',
            label: t('wa.status.number'),
            children: status.displayPhone ? formatMobile(status.displayPhone) : t('common.dash'),
          },
          ...(canCost
            ? [
                {
                  key: 'budget',
                  label: t('wa.status.budget'),
                  children:
                    used === null || used === undefined
                      ? t('wa.status.budget_none')
                      : t('wa.status.budget_used', { percent: used }),
                },
              ]
            : []),
          {
            key: 'upd',
            label: t('wa.status.updated'),
            children: status.updatedAt ? formatDateTime(status.updatedAt) : t('common.dash'),
          },
        ]}
      />
    </Card>
  );
}

function PreviewModal({ tpl, onClose }: { tpl: Template; onClose: () => void }) {
  const { t } = useTranslation();
  const bp = useBp();
  const names = tpl.variables.length ? tpl.variables : bodyVariables(tpl.body);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [out, setOut] = useState<{ body: string; sendable: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => {
      previewTemplate(tpl.id, vars).then(
        (r) => {
          setOut({ body: r.body, sendable: r.sendable });
          setFailed(false);
        },
        () => setFailed(true),
      );
    }, 300);
    return () => clearTimeout(id);
  }, [tpl.id, vars]);
  const approved = tpl.providerStatus === 'APPROVED';
  return (
    <Modal
      open
      title={t('wa.tpl.preview_title', { code: tpl.code })}
      onCancel={onClose}
      footer={<Button onClick={onClose}>{t('wa.tpl.close')}</Button>}
      width={bp === 'xs' ? '100%' : 520}
      style={bp === 'xs' ? { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 } : undefined}
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        {names.map((n) => (
          <Input
            key={n}
            addonBefore={n}
            value={vars[n] ?? ''}
            onChange={(e) => setVars((v) => ({ ...v, [n]: e.target.value }))}
            aria-label={n}
          />
        ))}
        <div
          data-testid="tpl-preview"
          style={{
            whiteSpace: 'pre-wrap',
            padding: 12,
            border: '1px dashed currentColor',
            borderRadius: 8,
          }}
        >
          {out?.body ?? tpl.body}
        </div>
        {failed && <Alert type="error" showIcon message={t('state.error.generic')} />}
        <Alert
          type={approved ? 'success' : 'warning'}
          showIcon
          message={
            approved
              ? t('wa.tpl.sendable')
              : t('wa.tpl.not_sendable', {
                  status: t(`status.whatsapp_template.${templateStatusKey(tpl.providerStatus)}`),
                })
          }
          description={approved ? undefined : t('wa.tpl.not_sendable_why')}
        />
        {tpl.rejectionReason && (
          <Alert
            type="error"
            showIcon
            message={t('wa.tpl.rejected_reason', { reason: tpl.rejectionReason })}
          />
        )}
      </Space>
    </Modal>
  );
}

function TemplateForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: Template | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const form = useZodForm(schema, {
    code: editing?.code ?? '',
    language: editing?.language,
    category: editing?.category,
    body: editing?.body ?? '',
  } as Partial<Values>);
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const save = useIdempotentMutation<z.output<typeof schema>, unknown>({
    mutationFn: async (v, config) =>
      editing
        ? (
            await api.patch(
              `/message-templates/${editing.id}`,
              { category: v.category, body: v.body },
              config,
            )
          ).data
        : (await api.post('/message-templates', v, config)).data,
    invalidate: [waKeys.all as unknown as string[]],
  });
  const body = form.watch('body') ?? '';
  const vars = bodyVariables(body);
  return (
    <Form
      form={form}
      submitLabel={t('common.button.save')}
      onSubmit={async (v) => {
        await save.mutateAsync(v);
        notify.success(t('wa.tpl.saved'));
        onDone();
      }}
    >
      <FormField
        name="code"
        label={t('wa.tpl.code')}
        extra={t('wa.tpl.code_help')}
        render={(f, invalid, id) => (
          <Input id={id} {...f} disabled={!!editing} status={invalid ? 'error' : undefined} />
        )}
      />
      <FormField
        name="language"
        label={t('wa.tpl.language')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            disabled={!!editing}
            value={f.value}
            onChange={f.onChange}
            status={invalid ? 'error' : undefined}
            options={[
              { value: 'EN', label: t('wa.lang.EN') },
              { value: 'HI', label: t('wa.lang.HI') },
            ]}
          />
        )}
      />
      <FormField
        name="category"
        label={t('wa.tpl.category')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            value={f.value}
            onChange={f.onChange}
            status={invalid ? 'error' : undefined}
            options={TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: t(`wa.category.${c}`) }))}
          />
        )}
      />
      <FormField
        name="body"
        label={t('wa.tpl.body')}
        extra={t('wa.tpl.body_help', { example: '{{req_no}}' })}
        render={(f, invalid, id) => (
          <Input.TextArea
            id={id}
            rows={6}
            maxLength={1024}
            showCount
            value={f.value ?? ''}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      {vars.length > 0 && (
        <Typography.Paragraph type="secondary">
          {t('wa.tpl.variables')}: {vars.join(', ')}
        </Typography.Paragraph>
      )}
    </Form>
  );
}

/** W-COM-02: template manager. Status follows Meta; only APPROVED templates can be sent. */
export default function TemplatesPage() {
  const { t } = useTranslation();
  const lp = useListParams();
  const status = useWaStatus();
  const query = useTemplates(lp.params);
  const [editing, setEditing] = useState<Template | null | 'new'>(null);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState<Template | null>(null);
  const waOn = !!status.data?.enabled && !!status.data?.configured.credentials;

  const submit = useIdempotentMutation<Template, unknown>({
    mutationFn: async (tpl, config) =>
      (await api.post(`/message-templates/${tpl.id}/submit`, {}, config)).data,
    invalidate: [waKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('wa.tpl.submitted')),
  });

  const columns: AdminColumn<Template>[] = [
    { key: 'code', title: t('wa.tpl.code'), card: 'title', render: (x) => x.code },
    {
      key: 'status',
      title: t('wa.tpl.status'),
      card: 'badge',
      render: (x) => (
        <StatusChip entity="whatsapp_template" status={templateStatusKey(x.providerStatus)} />
      ),
    },
    { key: 'lang', title: t('wa.tpl.language'), render: (x) => t(`wa.lang.${x.language}`) },
    {
      key: 'cat',
      title: t('wa.tpl.category'),
      render: (x) => (
        <Space size={4} wrap>
          {t(`wa.category.${x.category}`)}
          {x.categoryMismatch && (
            <Tag color="warning">
              {t('wa.tpl.category_changed', { category: x.providerCategory })}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      key: 'body',
      title: t('wa.tpl.body'),
      priority: 2,
      render: (x) => (
        <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0, maxWidth: 360 }}>
          {x.body}
        </Typography.Paragraph>
      ),
    },
    {
      key: 'send',
      title: t('wa.tpl.can_send'),
      priority: 2,
      render: (x) =>
        x.providerStatus === 'APPROVED' && x.isActive ? (
          <Typography.Text>{t('wa.tpl.sendable')}</Typography.Text>
        ) : (
          <Typography.Text type="secondary">{t('wa.tpl.not_sendable_short')}</Typography.Text>
        ),
    },
    {
      key: 'actions',
      title: t('tasks.field.actions'),
      card: 'actions',
      render: (x) => {
        const editable = x.providerStatus === 'DRAFT' || x.providerStatus === 'REJECTED';
        return (
          <Space wrap size={4} style={{ maxWidth: 220 }}>
            <Button size="small" icon={<EyeOutlined />} onClick={() => setPreview(x)}>
              {t('wa.tpl.preview')}
            </Button>
            {editable && (
              <Button size="small" icon={<EditOutlined />} onClick={() => setEditing(x)}>
                {t('wa.tpl.edit')}
              </Button>
            )}
            {editable && (
              <Tooltip title={waOn ? undefined : t('wa.tpl.submit_disabled')}>
                <Button
                  size="small"
                  type="primary"
                  icon={<SendOutlined />}
                  disabled={!waOn || submit.isPending}
                  onClick={() => submit.mutate(x)}
                >
                  {t('wa.tpl.submit')}
                </Button>
              </Tooltip>
            )}
          </Space>
        );
      },
    },
  ];

  const closeForm = () => setEditing(null);

  return (
    <PageContainer title={t('wa.tpl.title')}>
      <WaDisabledBanner />
      {status.data && <StatusPanel status={status.data} />}
      {status.isError && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={t('wa.status.load_failed')}
          action={
            <Button size="small" onClick={() => void status.refetch()}>
              {t('state.error.retry')}
            </Button>
          }
        />
      )}
      <ListToolbar
        action={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing('new')}>
            {t('wa.tpl.new')}
          </Button>
        }
      >
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('wa.tpl.search')}
          aria-label={t('wa.tpl.search')}
          style={{ width: 220 }}
        />
        <Select
          allowClear
          value={lp.filters.status}
          onChange={(v) => lp.setFilter('status', v)}
          placeholder={t('wa.tpl.status')}
          aria-label={t('wa.tpl.status')}
          style={{ width: 180 }}
          options={TEMPLATE_STATUSES.map((s) => ({
            value: s,
            label: t(`status.whatsapp_template.${templateStatusKey(s)}`),
          }))}
        />
        <Select
          allowClear
          value={lp.filters.category}
          onChange={(v) => lp.setFilter('category', v)}
          placeholder={t('wa.tpl.category')}
          aria-label={t('wa.tpl.category')}
          style={{ width: 160 }}
          options={TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: t(`wa.category.${c}`) }))}
        />
        <Select
          allowClear
          value={lp.filters.language}
          onChange={(v) => lp.setFilter('language', v)}
          placeholder={t('wa.tpl.language')}
          aria-label={t('wa.tpl.language')}
          style={{ width: 140 }}
          options={[
            { value: 'EN', label: t('wa.lang.EN') },
            { value: 'HI', label: t('wa.lang.HI') },
          ]}
        />
      </ListToolbar>
      <AdminTable
        ariaLabel={t('wa.tpl.title')}
        query={{
          ...query,
          data: query.data
            ? { ...query.data, data: query.data.data.map((x) => ({ ...x })) }
            : undefined,
        }}
        columns={columns}
        rowKey={(x) => x.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('wa.tpl.empty'),
        }}
      />
      <FormDrawer
        open={editing !== null}
        title={editing === 'new' ? t('wa.tpl.new') : t('wa.tpl.edit')}
        onClose={() => {
          if (dirty && !window.confirm(t('val.unsaved'))) return;
          setDirty(false);
          closeForm();
        }}
      >
        <TemplateForm
          editing={editing === 'new' ? null : editing}
          setDirty={setDirty}
          onDone={() => {
            setDirty(false);
            closeForm();
          }}
        />
      </FormDrawer>
      {preview && <PreviewModal tpl={preview} onClose={() => setPreview(null)} />}
    </PageContainer>
  );
}
