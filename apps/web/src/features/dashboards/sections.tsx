import { Col, Flex, Progress, Row, Space, Table, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { StatusChip } from '@/components/StatusChip';
import { enquiryStatusKey, type EnquiryStatus } from '@/features/enquiries/api';
import { formatDateTime } from '@/lib/dates';
import { compactInr, fullInr } from '@/lib/money';
import { statusColours } from '@/theme';
import type { RedItem } from './api';
import { drillHref } from './drill';
import { fmtPct } from './KpiTile';

import {
  Block,
  dueText,
  ZoneBadge,
  taskRef,
  type T,
  arr,
  nf,
  num,
  str,
  type Rows,
} from './sectionHelpers';

export { dueText, ZoneBadge };
export {
  EscalationsToMe,
  MyTasks,
  PendingConfirmations,
  MyEnquiries,
  HeatChip,
  AreaBranches,
} from './personalSections';

export function LiveRequirements({ data }: { data: Record<string, Record<string, number>> }) {
  const { t } = useTranslation();
  const e = Object.entries(data['enquiries'] ?? {});
  const p = Object.entries(data['placements'] ?? {});
  const List_ = ({
    rows,
    entity,
  }: {
    rows: [string, number][];
    entity: 'enquiry' | 'placement';
  }) => (
    <Flex vertical gap={6}>
      {rows.length === 0 && (
        <Typography.Text type="secondary">{t('dashboards.none_open')}</Typography.Text>
      )}
      {rows.map(([s, n]) => (
        <Flex key={s} justify="space-between" align="center" gap={8}>
          <StatusChip
            entity={entity}
            status={
              (entity === 'enquiry'
                ? enquiryStatusKey(s as EnquiryStatus)
                : s.toLowerCase()) as never
            }
          />
          <Typography.Text strong>{nf(n)}</Typography.Text>
        </Flex>
      ))}
    </Flex>
  );
  // a role that sees neither list (the system administrator) gets no empty card
  if (!data['enquiries'] && !data['placements']) return null;
  return (
    <Block title={t('dashboards.sec.live')} testId="sec-live">
      <Row gutter={[16, 16]}>
        {data['enquiries'] && (
          <Col xs={24} md={12}>
            <Typography.Text type="secondary">{t('dashboards.sec.live_enquiries')}</Typography.Text>
            <List_ rows={e} entity="enquiry" />
          </Col>
        )}
        {data['placements'] && (
          <Col xs={24} md={12}>
            <Typography.Text type="secondary">
              {t('dashboards.sec.live_placements')}
            </Typography.Text>
            <List_ rows={p} entity="placement" />
          </Col>
        )}
      </Row>
    </Block>
  );
}

function redChip(i: RedItem['items'][number], t: T): string {
  const first = i.taskType ? taskRef(i.taskType, i.number, i.entity, t) : i.number;
  // never repeat a part (the branch name used to show twice when a row had no number)
  return [...new Set([first, i.branch].filter(Boolean))].join(' · ');
}

export function RedItems({ items }: { items: RedItem[] }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.red')} testId="sec-red">
      <Flex vertical gap={12}>
        {items.map((r) => {
          const href = drillHref(r.drill);
          return (
            <div
              key={r.id}
              data-testid={`red-${r.id}`}
              style={{
                borderInlineStart: `4px solid ${statusColours.red.solid}`,
                paddingInlineStart: 12,
              }}
            >
              <Flex justify="space-between" gap={8} wrap>
                <Typography.Text strong>
                  {t(`dashboards.red.${r.id}`, { defaultValue: r.id })}: {nf(r.count)}
                </Typography.Text>
                {href && <Link to={href}>{t('dashboards.view_list')}</Link>}
              </Flex>
              {r.oldestAt && (
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {t('dashboards.red.oldest', { at: formatDateTime(r.oldestAt) })}
                </Typography.Text>
              )}
              <div>
                {r.items.map((i) => (
                  <Tag key={i.id} style={{ marginTop: 4 }}>
                    {redChip(i, t)}
                  </Tag>
                ))}
              </div>
            </div>
          );
        })}
      </Flex>
    </Block>
  );
}

export function League({ data }: { data: { zones: Rows; branches: Rows } }) {
  const { t } = useTranslation();
  const cols = (first: string, zone: boolean) => [
    {
      title: first,
      render: (_v: unknown, r: Record<string, unknown>) =>
        zone ? <ZoneBadge name={str(r['label'])} /> : str(r['label']),
    },
    {
      title: t('dashboards.col.received'),
      align: 'right' as const,
      render: (_v: unknown, r: Record<string, unknown>) => nf(num(r['received'])),
    },
    {
      title: t('dashboards.col.converted'),
      align: 'right' as const,
      render: (_v: unknown, r: Record<string, unknown>) =>
        `${nf(num(r['converted']))} (${fmtPct(r['conversionPct'] as number | null)})`,
    },
    {
      title: t('dashboards.col.placed'),
      align: 'right' as const,
      render: (_v: unknown, r: Record<string, unknown>) => nf(num(r['placed'])),
    },
    {
      title: t('dashboards.col.failed'),
      align: 'right' as const,
      render: (_v: unknown, r: Record<string, unknown>) =>
        `${nf(num(r['failed']))} (${fmtPct(r['successRatePct'] as number | null)} ${t('dashboards.col.success_short')})`,
    },
    {
      title: '',
      render: (_v: unknown, r: Record<string, unknown>) => {
        const href = drillHref(r['drill'] as never);
        return href ? <Link to={href}>{t('dashboards.view_list')}</Link> : null;
      },
    },
  ];
  return (
    <Block title={t('dashboards.sec.league')} testId="sec-league">
      <Space direction="vertical" style={{ width: '100%' }} size={16}>
        {data.zones.length > 0 && (
          <Table
            size="small"
            pagination={false}
            rowKey={(r) => str(r['key'])}
            dataSource={data.zones}
            columns={cols(t('dashboards.col.zone'), true)}
            scroll={{ x: 'max-content' }}
          />
        )}
        <Table
          size="small"
          pagination={false}
          rowKey={(r) => str(r['key'])}
          dataSource={data.branches}
          columns={cols(t('dashboards.col.branch'), false)}
          scroll={{ x: 'max-content' }}
        />
      </Space>
    </Block>
  );
}

export function MessagingCost({
  data,
  canOpen,
}: {
  data: Record<string, unknown>;
  canOpen: boolean;
}) {
  const { t } = useTranslation();
  const totals = (data['totals'] ?? {}) as Record<string, number>;
  const budget = (data['budget'] ?? {}) as {
    budgetPaise: number;
    usedPercent: number | null;
    levelsCrossed: number[];
  };
  const by = arr(data['byBranch']);
  return (
    <Block
      title={t('dashboards.sec.cost', { month: str(data['month']) })}
      testId="sec-cost"
      extra={
        canOpen ? (
          <Link to={`/communication/cost?from=${str(data['month'])}&to=${str(data['month'])}`}>
            {t('dashboards.sec.cost_open')}
          </Link>
        ) : null
      }
    >
      <Flex gap={24} wrap>
        <Statistic2
          label={t('dashboards.cost.spend')}
          value={fullInr(num(totals['costPaise']), true)}
        />
        <Statistic2 label={t('dashboards.cost.messages')} value={nf(num(totals['messages']))} />
        <Statistic2
          label={t('dashboards.cost.with_gst')}
          value={fullInr(num(totals['totalWithGstPaise']), true)}
        />
      </Flex>
      {budget.budgetPaise > 0 && budget.usedPercent !== null && (
        <div style={{ marginTop: 12 }}>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {t('dashboards.cost.budget', {
              used: budget.usedPercent,
              budget: compactInr(budget.budgetPaise, t),
            })}
            {budget.levelsCrossed.length > 0
              ? ` \u00B7 ${t('dashboards.cost.alert', { level: Math.max(...budget.levelsCrossed) })}`
              : ''}
          </Typography.Text>
          <Progress
            percent={Math.min(100, budget.usedPercent)}
            showInfo={false}
            strokeColor={
              budget.usedPercent >= 100
                ? statusColours.red.solid
                : budget.usedPercent >= 80
                  ? statusColours.amber.solid
                  : statusColours.blue.solid
            }
          />
        </div>
      )}
      {by.length > 0 && (
        <Table
          style={{ marginTop: 8 }}
          size="small"
          pagination={false}
          rowKey={(r) => str(r['branchId'])}
          dataSource={by}
          columns={[
            {
              title: t('dashboards.col.branch'),
              render: (_v, r) => (r['branchName'] as string) ?? t('dashboards.cost.unattributed'),
            },
            {
              title: t('dashboards.cost.messages'),
              align: 'right',
              render: (_v, r) => nf(num(r['messages'])),
            },
            {
              title: t('dashboards.cost.spend'),
              align: 'right',
              render: (_v, r) => fullInr(num(r['costPaise']), true),
            },
          ]}
        />
      )}
    </Block>
  );
}

function Statistic2({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {label}
      </Typography.Text>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{value}</div>
    </div>
  );
}

export function RateVariance({
  data,
}: {
  data: { quotes: number; anomalous: number; anomalousPct: number | null };
}) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.variance')} testId="sec-variance">
      <Statistic2
        label={t('dashboards.variance.anomalous')}
        value={`${nf(data.anomalous)} / ${nf(data.quotes)} (${fmtPct(data.anomalousPct)})`}
      />
    </Block>
  );
}

export function TopClients({ rows }: { rows: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.clients')} testId="sec-clients">
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => str(r['clientId'])}
        dataSource={rows}
        columns={[
          { title: t('dashboards.col.client'), render: (_v, r) => str(r['name']) },
          {
            title: t('dashboards.col.enquiries'),
            align: 'right',
            render: (_v, r) => nf(num(r['enquiries'])),
          },
          {
            title: '',
            render: (_v, r) => {
              const h = drillHref(r['drill'] as never);
              return h ? <Link to={h}>{t('dashboards.view_list')}</Link> : null;
            },
          },
        ]}
      />
    </Block>
  );
}

export function Workload({ rows }: { rows: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.workload')} testId="sec-workload">
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => str(r['employeeId'])}
        dataSource={rows}
        scroll={{ x: 'max-content' }}
        columns={[
          { title: t('dashboards.col.employee'), render: (_v, r) => str(r['name']) },
          {
            title: t('dashboards.col.open'),
            align: 'right',
            render: (_v, r) => nf(num(r['open'])),
          },
          {
            title: t('dashboards.col.overdue'),
            align: 'right',
            render: (_v, r) => nf(num(r['overdue'])),
          },
        ]}
      />
    </Block>
  );
}

export function OwnFleet({ counts, free }: { counts: Record<string, number>; free?: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.fleet')} testId="sec-fleet">
      <Flex gap={8} wrap>
        {Object.entries(counts).map(([s, n]) => (
          <Space key={s} size={4}>
            <StatusChip entity="fleet_vehicle" status={s.toLowerCase() as never} />
            <Typography.Text strong>{nf(n)}</Typography.Text>
          </Space>
        ))}
      </Flex>
      {free && free.length > 0 && (
        <Table
          style={{ marginTop: 8 }}
          size="small"
          pagination={false}
          rowKey={(r) => str(r['id'])}
          dataSource={free}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('dashboards.col.reg_no'), render: (_v, r) => str(r['regNo']) },
            { title: t('dashboards.col.vehicle_type'), render: (_v, r) => str(r['vehicleType']) },
            { title: t('dashboards.col.branch'), render: (_v, r) => str(r['homeBranch']) },
          ]}
        />
      )}
    </Block>
  );
}
