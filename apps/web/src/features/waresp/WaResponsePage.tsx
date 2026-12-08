import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  MinusCircleOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Col, DatePicker, Flex, Row, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { ExportButton } from '@/features/registers/ExportButton';
import { BranchSelect } from '@/features/supply/ui';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDateTime, pickerDateFormat } from '@/lib/dates';
import {
  METRICS,
  downloadWaResponse,
  useWaConversations,
  useWaResponse,
  type BranchRow,
  type ConversationRow,
  type Metric,
  type Outcome,
  type PersonRow,
  type ResponseRow,
  type WaFilters,
} from './api';

const DAY = 'YYYY-MM-DD';

/** Dates in the URL are IST calendar days (the API takes the same days); default is the last 30 days. */
export function filtersFromUrl(v: Record<string, string>): WaFilters {
  const to = dayjs(v['to'] || undefined);
  const from = v['from'] ? dayjs(v['from']) : to.subtract(29, 'day');
  const metric = (METRICS as readonly string[]).includes(v['metric'] ?? '')
    ? (v['metric'] as Metric)
    : undefined;
  return {
    from: from.format(DAY),
    to: to.format(DAY),
    branchId: v['branchId'] || undefined,
    metric,
    person: metric ? v['person'] || undefined : undefined,
    branch: metric ? v['branch'] || undefined : undefined,
    page: Math.max(1, Number(v['page']) || 1),
  };
}

const OUTCOME: Record<Outcome, { icon: ReactNode; color: string }> = {
  WITHIN: { icon: <CheckCircleOutlined />, color: 'success' },
  LATE: { icon: <ClockCircleOutlined />, color: 'warning' },
  UNANSWERED: { icon: <CloseCircleOutlined />, color: 'error' },
  CLOSED: { icon: <MinusCircleOutlined />, color: 'default' },
};

function Tile({
  id,
  label,
  value,
  hint,
  onOpen,
}: {
  id: string;
  label: string;
  value: string;
  hint?: string;
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card size="small" data-testid={`waresp-tile-${id}`} style={{ height: '100%' }}>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {label}
      </Typography.Text>
      <div style={{ fontSize: 32, lineHeight: '40px', fontWeight: 700 }}>{value}</div>
      {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
      {onOpen && (
        <div>
          <Button type="link" size="small" style={{ padding: 0 }} onClick={onOpen}>
            {t('waresp.show_list')}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** WhatsApp inbox response report (US-M17-10): KPI row, tables by person and branch, drill-down list, Excel export. */
export default function WaResponsePage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const filters = useMemo(() => filtersFromUrl(url.values), [url.values]);
  const canExport = usePermission(['reports.export']);
  const query = useWaResponse(filters);
  const list = useWaConversations(filters);
  const nf = formatIndianNumber;

  const minutes = (n: number | null) => {
    if (n === null) return '\u2014';
    if (n < 120) return t('waresp.min', { n: nf(n) });
    return t('waresp.hours_min', { h: Math.floor(n / 60), m: Math.round(n % 60) });
  };
  const pct = (n: number | null) => (n === null ? '\u2014' : `${n}%`);
  const open = (metric: Metric, extra: { person?: string; branch?: string } = {}) =>
    url.set({ metric, person: extra.person, branch: extra.branch });

  /** A number that opens the conversations behind it. */
  const link = (label: string, row: ResponseRow, metric: Metric, extra: object, empty = false) =>
    row.conversations === 0 || empty ? (
      label
    ) : (
      <Button
        type="link"
        size="small"
        style={{ padding: 0 }}
        onClick={() => open(metric, extra)}
        aria-label={t('waresp.open_list', { value: label })}
      >
        {label}
      </Button>
    );

  const numberCols = <R extends ResponseRow>(extra: (r: R) => object): AdminColumn<R>[] => [
    {
      key: 'conv',
      title: t('waresp.col.conversations'),
      align: 'right',
      render: (r) => link(nf(r.conversations), r, 'all', extra(r)),
    },
    {
      key: 'median',
      title: t('waresp.col.median'),
      align: 'right',
      render: (r) => minutes(r.medianFirstReplyMin),
    },
    {
      key: 'within',
      title: t('waresp.col.pct_within'),
      align: 'right',
      render: (r) => link(pct(r.pctWithinTimer), r, 'within', extra(r), r.pctWithinTimer === null),
    },
    {
      key: 'unanswered',
      title: t('waresp.col.unanswered'),
      align: 'right',
      render: (r) => link(nf(r.unanswered), r, 'unanswered', extra(r), r.unanswered === 0),
    },
  ];
  const personCols: AdminColumn<PersonRow>[] = [
    {
      key: 'name',
      title: t('waresp.col.person'),
      card: 'title',
      render: (r) => r.name ?? t('waresp.not_assigned'),
    },
    ...numberCols<PersonRow>((r) => ({ person: r.personId ?? 'none' })),
  ];
  const branchCols: AdminColumn<BranchRow>[] = [
    {
      key: 'name',
      title: t('waresp.col.branch'),
      card: 'title',
      render: (r) => r.name ?? t('waresp.no_branch'),
    },
    ...numberCols<BranchRow>((r) => ({ branch: r.branchId ?? 'none' })),
  ];
  const convCols: AdminColumn<ConversationRow>[] = [
    {
      key: 'who',
      title: t('waresp.col.vendor'),
      card: 'title',
      render: (r) => (
        <Link to={`/whatsapp/${r.id}`}>
          {r.vendorFirm ?? r.contactName ?? r.contactPhoneMasked}
        </Link>
      ),
    },
    {
      key: 'started',
      title: t('waresp.col.started'),
      render: (r) => formatDateTime(r.startedAt),
    },
    {
      key: 'person',
      title: t('waresp.col.person'),
      priority: 2,
      render: (r) => r.assignedTo?.name ?? t('waresp.not_assigned'),
    },
    {
      key: 'branch',
      title: t('waresp.col.branch'),
      priority: 2,
      render: (r) => r.branch?.name ?? t('waresp.no_branch'),
    },
    {
      key: 'reply',
      title: t('waresp.col.reply_time'),
      align: 'right',
      render: (r) => minutes(r.replyMin),
    },
    {
      key: 'outcome',
      title: t('waresp.col.outcome'),
      card: 'badge',
      render: (r) => (
        <Tag icon={OUTCOME[r.outcome].icon} color={OUTCOME[r.outcome].color}>
          {t(`waresp.outcome.${r.outcome}`)}
        </Tag>
      ),
    },
  ];

  const range: [dayjs.Dayjs, dayjs.Dayjs] = [dayjs(filters.from), dayjs(filters.to)];
  const drillLabel = [
    filters.metric ? t(`waresp.metric.${filters.metric}`) : '',
    filters.person
      ? `${t('waresp.col.person')}: ${
          filters.person === 'none'
            ? t('waresp.not_assigned')
            : (query.data?.byPerson.find((p) => p.personId === filters.person)?.name ?? '')
        }`
      : '',
    filters.branch
      ? `${t('waresp.col.branch')}: ${
          filters.branch === 'none'
            ? t('waresp.no_branch')
            : (query.data?.byBranch.find((b) => b.branchId === filters.branch)?.name ?? '')
        }`
      : '',
  ]
    .filter(Boolean)
    .join(' \u00B7 ');

  return (
    <PageContainer title={t('waresp.title')} content={t('waresp.intro')}>
      <ListToolbar
        action={
          canExport ? (
            <ExportButton
              formats={['xlsx']}
              run={(_f, onProgress) => downloadWaResponse(filters, onProgress)}
              disabled={query.isPending || query.isError}
            />
          ) : undefined
        }
      >
        <DatePicker.RangePicker
          allowClear={false}
          format={pickerDateFormat}
          aria-label={t('waresp.filter.period')}
          value={range}
          onChange={(r) =>
            r?.[0] && r[1] && url.set({ from: r[0].format(DAY), to: r[1].format(DAY) })
          }
          disabledDate={(d) => d.isAfter(dayjs(), 'day')}
        />
        <div style={{ width: 200 }}>
          <BranchSelect
            value={filters.branchId}
            onChange={(v) => url.set({ branchId: v })}
            placeholder={t('waresp.filter.all_branches')}
            ariaLabel={t('waresp.filter.branch')}
          />
        </div>
      </ListToolbar>

      <QueryState
        query={query}
        isEmpty={(r) => r.totals.conversations === 0}
        empty={{
          title: t('waresp.empty.title'),
          action: <Typography.Text type="secondary">{t('waresp.empty.body')}</Typography.Text>,
        }}
        skeleton={{ variant: 'dashboard' }}
      >
        {(r) => (
          <Flex vertical gap={16}>
            <Row gutter={[16, 16]}>
              <Col xs={12} md={6}>
                <Tile
                  id="conversations"
                  label={t('waresp.kpi.conversations')}
                  value={nf(r.totals.conversations)}
                  onOpen={() => open('all')}
                />
              </Col>
              <Col xs={12} md={6}>
                <Tile
                  id="median"
                  label={t('waresp.kpi.median')}
                  value={minutes(r.totals.medianFirstReplyMin)}
                  hint={t('waresp.kpi.median_hint', { n: nf(r.totals.replied) })}
                />
              </Col>
              <Col xs={12} md={6}>
                <Tile
                  id="within"
                  label={t('waresp.kpi.within')}
                  value={pct(r.totals.pctWithinTimer)}
                  hint={t('waresp.kpi.within_hint')}
                  onOpen={r.totals.withinTimer ? () => open('within') : undefined}
                />
              </Col>
              <Col xs={12} md={6}>
                <Tile
                  id="unanswered"
                  label={t('waresp.kpi.unanswered')}
                  value={nf(r.totals.unanswered)}
                  hint={t('waresp.kpi.unanswered_hint')}
                  onOpen={r.totals.unanswered ? () => open('unanswered') : undefined}
                />
              </Col>
            </Row>

            {filters.metric && (
              <Card
                size="small"
                data-testid="waresp-drill"
                title={t('waresp.drill.title')}
                extra={
                  <Button
                    onClick={() =>
                      url.set({ metric: undefined, person: undefined, branch: undefined })
                    }
                  >
                    {t('waresp.drill.close')}
                  </Button>
                }
              >
                <Typography.Paragraph type="secondary">{drillLabel}</Typography.Paragraph>
                <AdminTable
                  query={list}
                  columns={convCols}
                  rowKey={(c) => c.id}
                  page={filters.page}
                  pageSize={25}
                  onPageChange={(p) => url.set({ page: p })}
                  empty={{ title: t('waresp.drill.empty') }}
                  ariaLabel={t('waresp.drill.title')}
                />
              </Card>
            )}

            <Typography.Title level={5} style={{ margin: 0 }}>
              {t('waresp.table.person')}
            </Typography.Title>
            <AdminTable
              query={{ ...query, data: { data: r.byPerson } }}
              columns={personCols}
              rowKey={(p) => p.personId ?? 'none'}
              pageSize={100}
              ariaLabel={t('waresp.table.person')}
            />
            <Typography.Title level={5} style={{ margin: 0 }}>
              {t('waresp.table.branch')}
            </Typography.Title>
            <AdminTable
              query={{ ...query, data: { data: r.byBranch } }}
              columns={branchCols}
              rowKey={(b) => b.branchId ?? 'none'}
              pageSize={100}
              ariaLabel={t('waresp.table.branch')}
            />
            <Typography.Text type="secondary">{t('waresp.timer_note')}</Typography.Text>
          </Flex>
        )}
      </QueryState>
    </PageContainer>
  );
}
