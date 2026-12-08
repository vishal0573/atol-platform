import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Col, DatePicker, Row, Table, Typography } from 'antd';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { formatIndianNumber } from '@atol/shared';
import { api } from '@/api/axios';
import { QueryState } from '@/components/QueryState';
import { ChartCard } from '@/features/dashboards/ChartCard';
import { HBarChart } from '@/features/dashboards/charts/lazy';
import { ListToolbar } from '@/components/ListToolbar';
import { BranchSelect } from '@/features/supply/ui';
import { useUrlState } from '@/hooks/useUrlState';
import { formatMonthYear } from '@/lib/dates';
import { compactInr, fullInr } from '@/lib/money';
import { channelColour } from '@/theme';

interface CostTotals {
  messages: number;
  /** Messages the provider reports as delivered or read. */
  delivered?: number;
  billable: number;
  costPaise: number;
  gstPaise: number;
  totalWithGstPaise: number;
}
interface CostRow {
  month: string;
  branchId: string | null;
  branchName: string | null;
  channel: string;
  category?: string | null;
  delivered?: number;
  messages: number;
  billable: number;
  costPaise: number;
}
interface CostReport {
  from: string;
  to: string;
  gstPercent: number;
  totals: CostTotals;
  byMonth: ({ month: string } & CostTotals)[];
  /** Months whose cost is over the monthly budget (US-M13-13 criterion 2). */
  budget?: {
    budgetPaise: number;
    /** False when the figures cover only some branches: the company budget is then not compared (D-99). */
    wholeCompany?: boolean;
    overBudget: { month: string; costPaise: number; overPaise: number }[];
  };
  rows: CostRow[];
}

const nf = formatIndianNumber;
const CHANNELS = ['WHATSAPP', 'SMS', 'EMAIL', 'OTHER'];
const chanOf = (c: string) => (CHANNELS.includes(c) ? c : 'OTHER');

/** W-COM-04 / ATOL-527: message cost per branch and channel for any month or range of months (GST shown separately). */
export default function CommCostPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'hi' ? 'hi' : 'en';
  const url = useUrlState();
  const now = dayjs().format('YYYY-MM');
  const re = /^\d{4}-(0[1-9]|1[0-2])$/;
  const from = re.test(url.values['from'] ?? '') ? (url.values['from'] as string) : now;
  const to = re.test(url.values['to'] ?? '') ? (url.values['to'] as string) : from;
  const branchId = url.values['branchId'] || undefined;
  const query = useQuery({
    queryKey: ['analytics', 'communication-cost', from, to, branchId],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<CostReport>('/analytics/communication-cost', {
          params: { from, to, branchId },
        })
      ).data,
  });

  return (
    <PageContainer title={t('registers.cost.title')} content={t('registers.cost.intro')}>
      <ListToolbar>
        <DatePicker.RangePicker
          picker="month"
          allowClear={false}
          aria-label={t('registers.cost.months')}
          value={[dayjs(`${from}-01`), dayjs(`${to}-01`)]}
          disabledDate={(d) => d.isAfter(dayjs(), 'month')}
          onChange={(r) =>
            r?.[0] && r[1] && url.set({ from: r[0].format('YYYY-MM'), to: r[1].format('YYYY-MM') })
          }
        />
        <div style={{ width: 220 }}>
          <BranchSelect
            value={branchId}
            onChange={(v) => url.set({ branchId: v })}
            placeholder={t('dashboards.filter.all_branches')}
            ariaLabel={t('dashboards.filter.branch')}
          />
        </div>
      </ListToolbar>
      <QueryState
        query={query}
        skeleton={{ variant: 'dashboard' }}
        isEmpty={(d) => d.rows.length === 0}
        empty={{ title: t('registers.cost.empty') }}
      >
        {(d) => <CostBody d={d} lang={lang} />}
      </QueryState>
    </PageContainer>
  );
}

function CostBody({ d, lang }: { d: CostReport; lang: 'en' | 'hi' }) {
  const { t } = useTranslation();
  const { branches, channels, cells, branchTotals } = useMemo(() => {
    const cells = new Map<string, CostRow>();
    const bt = new Map<string, number>();
    const names = new Map<string, string>();
    for (const r of d.rows) {
      const b = r.branchId ?? 'none';
      names.set(b, r.branchName ?? t('registers.cost.unattributed'));
      const k = `${b}|${chanOf(r.channel)}`;
      const c = cells.get(k) ?? {
        ...r,
        channel: chanOf(r.channel),
        messages: 0,
        billable: 0,
        costPaise: 0,
      };
      c.messages += r.messages;
      c.billable += r.billable;
      c.costPaise += r.costPaise;
      cells.set(k, c);
      bt.set(b, (bt.get(b) ?? 0) + r.costPaise);
    }
    const branches = [...bt.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => ({ id, name: names.get(id) ?? '' }));
    const channels = CHANNELS.filter((c) => [...cells.keys()].some((k) => k.endsWith(`|${c}`)));
    return { branches, channels, cells, branchTotals: bt };
  }, [d.rows, t]);
  const chLabel = (c: string) => t(`registers.cost.channel.${c}`, { defaultValue: c });
  const tableRows = [...cells.values()].sort((a, b) => b.costPaise - a.costPaise);
  const tot = d.totals;
  const summary = t('registers.cost.summary', {
    total: compactInr(tot.costPaise, t),
    branches: branches.length,
    top: branches[0]?.name ?? '',
  });
  const over = d.budget?.overBudget ?? [];
  const categories = useMemo(() => {
    const m = new Map<
      string,
      { category: string | null; messages: number; delivered: number; costPaise: number }
    >();
    for (const r of d.rows) {
      const k = r.category ?? '';
      const c = m.get(k) ?? {
        category: r.category ?? null,
        messages: 0,
        delivered: 0,
        costPaise: 0,
      };
      c.messages += r.messages;
      c.delivered += r.delivered ?? 0;
      c.costPaise += r.costPaise;
      m.set(k, c);
    }
    return [...m.values()].sort((a, b) => b.costPaise - a.costPaise);
  }, [d.rows]);
  return (
    <Row gutter={[16, 16]}>
      {d.budget?.wholeCompany === false && (d.budget?.budgetPaise ?? 0) > 0 && (
        <Col span={24}>
          <Alert
            type="info"
            showIcon
            data-testid="cost-budget-company-only"
            message={t('registers.cost.budget_company_only', {
              budget: fullInr(d.budget.budgetPaise, true),
            })}
          />
        </Col>
      )}
      {over.length > 0 && (
        <Col span={24}>
          <Alert
            type="warning"
            showIcon
            data-testid="cost-over-budget"
            message={t('registers.cost.over_budget', {
              budget: fullInr(d.budget?.budgetPaise ?? 0, true),
            })}
            description={over
              .map((o) =>
                t('registers.cost.over_line', {
                  month: formatMonthYear(o.month, lang),
                  cost: fullInr(o.costPaise, true),
                  over: fullInr(o.overPaise, true),
                }),
              )
              .join(' · ')}
          />
        </Col>
      )}
      <Col span={24}>
        <Row gutter={[16, 16]} data-testid="cost-tiles">
          {[
            ['messages', nf(tot.messages)],
            ['delivered', nf(tot.delivered ?? 0)],
            ['billable', nf(tot.billable)],
            ['cost', fullInr(tot.costPaise, true)],
            ['gst', `${fullInr(tot.gstPaise, true)} (${d.gstPercent}%)`],
            ['total', fullInr(tot.totalWithGstPaise, true)],
          ].map(([k, v]) => (
            <Col key={k} xs={24} sm={12} lg={8} xl={{ flex: '1 1 0' }}>
              <Card size="small">
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {t(`registers.cost.tile.${k}`)}
                </Typography.Text>
                <div style={{ fontSize: 24, fontWeight: 700 }} data-testid={`cost-${k}`}>
                  {v}
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      </Col>
      <Col xs={24} xl={14}>
        <ChartCard
          testId="cost-chart"
          title={t('registers.cost.by_branch')}
          summary={summary}
          note={t('registers.cost.gst_note')}
          chart={
            <HBarChart
              stacked
              labels={branches.map((b) => b.name)}
              series={channels.map((c) => ({
                name: chLabel(c),
                colour: channelColour[c] ?? channelColour['OTHER'] ?? '',
                values: branches.map((b) => cells.get(`${b.id}|${c}`)?.costPaise ?? 0),
              }))}
              axisFormatter={(v) => compactInr(v, t)}
              tooltip={(i) => {
                const b = branches[i];
                if (!b) return '';
                return `<b>${b.name}</b> \u00B7 ${fullInr(branchTotals.get(b.id) ?? 0, true)}<br/>${channels
                  .map(
                    (c) =>
                      `${chLabel(c)}: <b>${fullInr(cells.get(`${b.id}|${c}`)?.costPaise ?? 0, true)}</b>`,
                  )
                  .join('<br/>')}`;
              }}
            />
          }
          table={<CostTable rows={tableRows} chLabel={chLabel} />}
        />
      </Col>
      <Col xs={24} xl={10}>
        <Card
          size="small"
          title={t('registers.cost.by_category')}
          data-testid="cost-categories"
          style={{ marginBottom: 16 }}
        >
          <Table
            size="small"
            pagination={false}
            rowKey={(r) => r.category ?? 'none'}
            dataSource={categories}
            scroll={{ x: 'max-content' }}
            columns={[
              {
                title: t('registers.cost.col.category'),
                render: (_v, r) =>
                  r.category
                    ? t(`registers.cost.category.${r.category}`, { defaultValue: r.category })
                    : t('registers.cost.no_category'),
              },
              {
                title: t('registers.cost.tile.delivered'),
                align: 'right',
                render: (_v, r) => nf(r.delivered),
              },
              {
                title: t('registers.cost.tile.cost'),
                align: 'right',
                render: (_v, r) => fullInr(r.costPaise, true),
              },
            ]}
          />
        </Card>
        <Card size="small" title={t('registers.cost.by_month')} data-testid="cost-months">
          <Table
            size="small"
            pagination={false}
            rowKey="month"
            dataSource={d.byMonth}
            scroll={{ x: 'max-content' }}
            columns={[
              {
                title: t('dashboards.col.month'),
                render: (_v, r) => formatMonthYear(r.month, lang),
              },
              {
                title: t('registers.cost.tile.messages'),
                align: 'right',
                render: (_v, r) => nf(r.messages),
              },
              {
                title: t('registers.cost.tile.cost'),
                align: 'right',
                render: (_v, r) => fullInr(r.costPaise, true),
              },
              {
                title: t('registers.cost.tile.total'),
                align: 'right',
                render: (_v, r) => fullInr(r.totalWithGstPaise, true),
              },
            ]}
          />
        </Card>
      </Col>
    </Row>
  );
}

function CostTable({ rows, chLabel }: { rows: CostRow[]; chLabel: (c: string) => string }) {
  const { t } = useTranslation();
  return (
    <Table
      size="small"
      pagination={false}
      rowKey={(r) => `${r.branchId}|${r.channel}`}
      dataSource={rows}
      scroll={{ x: 'max-content' }}
      columns={[
        {
          title: t('dashboards.col.branch'),
          render: (_v, r) => r.branchName ?? t('registers.cost.unattributed'),
        },
        { title: t('registers.cost.col.channel'), render: (_v, r) => chLabel(r.channel) },
        {
          title: t('registers.cost.tile.messages'),
          align: 'right',
          render: (_v, r) => nf(r.messages),
        },
        {
          title: t('registers.cost.tile.billable'),
          align: 'right',
          render: (_v, r) => nf(r.billable),
        },
        {
          title: t('registers.cost.tile.cost'),
          align: 'right',
          render: (_v, r) => fullInr(r.costPaise, true),
        },
      ]}
    />
  );
}
