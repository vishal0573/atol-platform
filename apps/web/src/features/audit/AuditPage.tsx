import { DownloadOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  Alert,
  AutoComplete,
  Button,
  Card,
  Col,
  DatePicker,
  Flex,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime, pickerDateFormat } from '@/lib/dates';
import { BranchSelect } from '../supply/ui';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  type AuditEntry,
  type AuditFilters,
  type AuditPageData,
} from './api';
import { DiffView } from './DiffView';
import { downloadAuditXlsx } from './exportXlsx';

const MAX_DAYS = 366;
const EXPORT_CAP = 5000;

const uuidOrEmpty = z
  .string()
  .trim()
  .refine((v) => v === '' || z.string().uuid().safeParse(v).success, 'val.invalid_uuid')
  .optional();

export const filterSchema = z
  .object({
    entity: z
      .string()
      .trim()
      .max(40, vmsg('val.max_length', { n: 40 }))
      .optional(),
    entityId: uuidOrEmpty,
    actorId: uuidOrEmpty,
    action: z.string().optional(),
    branchId: z.string().optional(),
    range: z.tuple([z.string(), z.string()]),
  })
  .superRefine((v, ctx) => {
    const [from, to] = v.range;
    if (!from || !to) {
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'val.required' });
      return;
    }
    if (to < from)
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'val.invalid_date_range' });
    else if (dayjs(to).diff(dayjs(from), 'day') > MAX_DAYS)
      ctx.addIssue({ code: 'custom', path: ['range'], message: 'val.range_too_long' });
  });
type Values = z.input<typeof filterSchema>;

const toFilters = (v: z.output<typeof filterSchema>): AuditFilters => ({
  entity: v.entity || undefined,
  entityId: v.entityId || undefined,
  actorId: v.actorId || undefined,
  action: v.action || undefined,
  branchId: v.branchId || undefined,
  from: dayjs(v.range[0]).startOf('day').toISOString(),
  to: dayjs(v.range[1]).endOf('day').toISOString(),
});

const defaultRange = (): [string, string] => [
  dayjs().subtract(29, 'day').format('YYYY-MM-DD'),
  dayjs().format('YYYY-MM-DD'),
];

async function fetchAudit(filters: AuditFilters, cursor?: string, limit = 30) {
  return (await api.get<AuditPageData>('/audit', { params: { ...filters, limit, cursor } })).data;
}

function ActionTag({ action }: { action: string }) {
  const { t } = useTranslation();
  return (
    <Tag style={{ marginInlineEnd: 0 }}>
      {t(`audit.action.${action}`, { defaultValue: action })}
    </Tag>
  );
}

function Meta({ e }: { e: AuditEntry }) {
  const { t } = useTranslation();
  const rows: [string, string | null][] = [
    ['audit.col.reason', e.reason],
    ['audit.meta.actor_id', e.actorId],
    ['audit.meta.entity_id', e.entityId],
    ['audit.meta.branch', e.branchId],
    ['audit.meta.ip', e.ip],
    ['audit.meta.request', e.requestId],
  ];
  return (
    <Flex vertical gap={2} style={{ marginBottom: 12 }}>
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <Typography.Text key={k} type="secondary" style={{ overflowWrap: 'anywhere' }}>
            {t(k)}: {v}
          </Typography.Text>
        ))}
    </Flex>
  );
}

function Expanded({ e }: { e: AuditEntry }) {
  return (
    <div>
      <Meta e={e} />
      <DiffView entry={e} />
    </div>
  );
}

function CardList({ rows }: { rows: AuditEntry[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Flex vertical gap={8}>
      {rows.map((e) => (
        <Card key={e.id} size="small" data-testid="audit-card">
          <Flex justify="space-between" gap={8} wrap>
            <Typography.Text strong>{e.entity}</Typography.Text>
            <ActionTag action={e.action} />
          </Flex>
          <Typography.Text type="secondary">
            {formatDateTime(e.at)} · {e.actorRole ?? t('common.dash')}
          </Typography.Text>
          <div>
            <Button
              size="small"
              type="link"
              style={{ paddingInline: 0 }}
              onClick={() => setOpen(open === e.id ? null : e.id)}
              aria-expanded={open === e.id}
            >
              {t(open === e.id ? 'audit.hide_changes' : 'audit.show_changes', {
                count: e.diff.length,
              })}
            </Button>
          </div>
          {open === e.id && <Expanded e={e} />}
        </Card>
      ))}
    </Flex>
  );
}

export default function AuditPage() {
  const { t } = useTranslation();
  const bp = useBp();
  const canExport = usePermission('export.run');
  const [filters, setFilters] = useState<AuditFilters>(() => {
    const [f, to] = defaultRange();
    return toFilters({ range: [f, to] } as z.output<typeof filterSchema>);
  });
  const [exporting, setExporting] = useState(false);
  const form = useZodForm(filterSchema, {
    entity: '',
    entityId: '',
    actorId: '',
    action: '',
    branchId: '',
    range: defaultRange(),
  });

  const query = useInfiniteQuery({
    queryKey: ['audit', filters],
    queryFn: ({ pageParam }) => fetchAudit(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];

  const exportAll = async () => {
    setExporting(true);
    try {
      const all: AuditEntry[] = [];
      let cursor: string | undefined;
      do {
        const page = await fetchAudit(filters, cursor, 100);
        all.push(...page.data);
        cursor = page.meta.nextCursor ?? undefined;
      } while (cursor && all.length < EXPORT_CAP);
      await downloadAuditXlsx(
        all,
        {
          headers: [
            'time',
            'actor_role',
            'actor_id',
            'action',
            'entity',
            'entity_id',
            'branch_id',
            'reason',
            'field',
            'old',
            'new',
          ].map((k) => t(`audit.export.col.${k}`)),
          restricted: t('audit.diff.restricted'),
          yes: t('audit.value.yes'),
          no: t('audit.value.no'),
          sheet: t('audit.title'),
        },
        `atol-audit-${dayjs().format('YYYYMMDD-HHmm')}.xlsx`,
      );
      notify.success(
        all.length >= EXPORT_CAP
          ? t('audit.toast.export_capped', { count: EXPORT_CAP })
          : t('audit.toast.exported', { count: all.length }),
      );
    } catch (e) {
      notify.error(errorMessage(toAppError(e)));
    } finally {
      setExporting(false);
    }
  };

  const serverErr = query.isError ? toAppError(query.error) : null;
  const filterErr =
    serverErr && serverErr.status === 422 && serverErr.fieldErrors.length > 0 ? serverErr : null;

  return (
    <PageContainer
      title={t('audit.title')}
      subTitle={bp === 'xs' ? undefined : t('audit.subtitle')}
    >
      <Card size="small" style={{ marginBottom: 16 }}>
        <Form
          form={form}
          name="audit-filters"
          guardUnsaved={false}
          onSubmit={(v) => setFilters(toFilters(v))}
          submitLabel={t('audit.search')}
          extra={
            <>
              <Button
                onClick={() => {
                  form.reset();
                  setFilters(toFilters({ range: defaultRange() } as z.output<typeof filterSchema>));
                }}
              >
                {t('audit.reset')}
              </Button>
              {canExport && (
                <Button
                  icon={<DownloadOutlined />}
                  loading={exporting}
                  disabled={rows.length === 0}
                  onClick={() => void exportAll()}
                >
                  {t('audit.export_xlsx')}
                </Button>
              )}
            </>
          }
        >
          <Row gutter={[16, 0]}>
            <Col xs={24} md={12} xl={6}>
              <FormField<Values>
                name="entity"
                label={t('audit.filter.entity')}
                render={(f, invalid, id) => (
                  <AutoComplete
                    id={id}
                    value={f.value as string}
                    onChange={f.onChange}
                    onBlur={f.onBlur}
                    allowClear
                    status={invalid ? 'error' : undefined}
                    options={AUDIT_ENTITIES.map((e) => ({ value: e }))}
                    filterOption={(input, o) =>
                      (o?.value ?? '').toLowerCase().includes(input.toLowerCase())
                    }
                    placeholder={t('audit.filter.entity_placeholder')}
                    style={{ width: '100%' }}
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12} xl={6}>
              <FormField<Values>
                name="entityId"
                label={t('audit.filter.entity_id')}
                render={(f, invalid, id) => (
                  <Input
                    id={id}
                    {...f}
                    value={f.value as string}
                    allowClear
                    status={invalid ? 'error' : undefined}
                    placeholder="xxxxxxxx-xxxx-..."
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12} xl={6}>
              <FormField<Values>
                name="actorId"
                label={t('audit.filter.actor')}
                render={(f, invalid, id) => (
                  <Input
                    id={id}
                    {...f}
                    value={f.value as string}
                    allowClear
                    status={invalid ? 'error' : undefined}
                    placeholder="xxxxxxxx-xxxx-..."
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12} xl={6}>
              <FormField<Values>
                name="action"
                label={t('audit.filter.action')}
                render={(f, _i, id) => (
                  <Select
                    id={id}
                    allowClear
                    value={(f.value as string) || undefined}
                    onChange={(v) => f.onChange(v ?? '')}
                    placeholder={t('audit.filter.any')}
                    options={AUDIT_ACTIONS.map((a) => ({
                      value: a,
                      label: t(`audit.action.${a}`),
                    }))}
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12} xl={6}>
              <FormField<Values>
                name="branchId"
                label={t('audit.filter.branch')}
                render={(f, invalid, id) => (
                  <BranchSelect
                    id={id}
                    value={f.value as string}
                    onChange={(v) => f.onChange(v ?? '')}
                    onBlur={f.onBlur}
                    invalid={invalid}
                    placeholder={t('audit.filter.any')}
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12} xl={12}>
              <FormField<Values>
                name="range"
                label={t('audit.filter.range')}
                extra={t('audit.filter.range_hint')}
                render={(f, invalid, id) => {
                  const v = f.value as [string, string] | undefined;
                  return (
                    <DatePicker.RangePicker
                      id={{ start: id }}
                      format={pickerDateFormat}
                      status={invalid ? 'error' : undefined}
                      disabledDate={(d) => d.isAfter(dayjs(), 'day')}
                      value={v?.[0] && v?.[1] ? [dayjs(v[0]), dayjs(v[1])] : null}
                      onChange={(r) =>
                        f.onChange(
                          r?.[0] && r[1]
                            ? [r[0].format('YYYY-MM-DD'), r[1].format('YYYY-MM-DD')]
                            : ['', ''],
                        )
                      }
                      style={{ width: '100%' }}
                    />
                  );
                }}
              />
            </Col>
          </Row>
        </Form>
      </Card>

      {filterErr ? (
        <Alert
          type="error"
          showIcon
          role="alert"
          message={filterErr.fieldErrors
            .map((fe) =>
              t(`val.${fe.code.toLowerCase()}`, { defaultValue: t('val.server_generic') }),
            )
            .join(' ')}
        />
      ) : (
        <QueryState
          query={query}
          isEmpty={() => rows.length === 0}
          empty={{ title: t('audit.empty') }}
          skeleton={{ variant: 'list' }}
        >
          {() => (
            <Flex vertical gap={12}>
              {bp === 'xs' ? (
                <CardList rows={rows} />
              ) : (
                <Table<AuditEntry>
                  size="middle"
                  rowKey="id"
                  pagination={false}
                  dataSource={rows}
                  scroll={{ x: 'max-content' }}
                  expandable={{ expandedRowRender: (e) => <Expanded e={e} /> }}
                  columns={[
                    {
                      key: 'at',
                      title: t('audit.col.time'),
                      render: (_v, e) => formatDateTime(e.at),
                    },
                    {
                      key: 'actor',
                      title: t('audit.col.actor'),
                      render: (_v, e) => e.actorRole ?? t('common.dash'),
                    },
                    {
                      key: 'action',
                      title: t('audit.col.action'),
                      render: (_v, e) => <ActionTag action={e.action} />,
                    },
                    {
                      key: 'entity',
                      title: t('audit.col.record'),
                      render: (_v, e) => (
                        <Space direction="vertical" size={0}>
                          <Typography.Text strong>{e.entity}</Typography.Text>
                          {e.entityId && (
                            <Typography.Text type="secondary" copyable={{ text: e.entityId }}>
                              {e.entityId.slice(0, 8)}
                            </Typography.Text>
                          )}
                        </Space>
                      ),
                    },
                    {
                      key: 'changes',
                      title: t('audit.col.changes'),
                      render: (_v, e) => t('audit.fields_changed', { count: e.diff.length }),
                    },
                    ...(bp === 'md' || bp === 'lg' || bp === 'xl'
                      ? [
                          {
                            key: 'reason',
                            title: t('audit.col.reason'),
                            render: (_v: unknown, e: AuditEntry) => e.reason ?? t('common.dash'),
                          },
                        ]
                      : []),
                  ]}
                />
              )}
              <Flex justify="space-between" align="center" wrap gap={8}>
                <Typography.Text type="secondary">
                  {t('audit.loaded', { count: rows.length })}
                </Typography.Text>
                {query.hasNextPage ? (
                  <Button
                    onClick={() => void query.fetchNextPage()}
                    loading={query.isFetchingNextPage}
                  >
                    {t('audit.load_more')}
                  </Button>
                ) : (
                  <Typography.Text type="secondary">{t('audit.end')}</Typography.Text>
                )}
              </Flex>
            </Flex>
          )}
        </QueryState>
      )}
    </PageContainer>
  );
}
