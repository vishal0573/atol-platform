import { List, Space, Table, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EscalationBadge } from '@/components/EscalationBadge';
import { StatusChip } from '@/components/StatusChip';
import { enquiryStatusKey, type EnquiryStatus } from '@/features/enquiries/api';
import { formatDateTime } from '@/lib/dates';
import { fullInr } from '@/lib/money';
import { statusColours } from '@/theme';
import { drillHref } from './drill';
import { fmtPct } from './KpiTile';

import {
  Block,
  dueText,
  ZoneBadge,
  taskRef,
  dash,
  nf,
  num,
  str,
  type Rows,
} from './sectionHelpers';

export function EscalationsToMe({ rows }: { rows: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.escalations_to_me')} testId="sec-esc">
      {rows.length === 0 ? (
        <Typography.Text type="secondary">{t('dashboards.none_open')}</Typography.Text>
      ) : (
        <List
          size="small"
          dataSource={rows}
          renderItem={(r) => (
            <List.Item>
              <Space wrap>
                <EscalationBadge level={Math.min(4, Math.max(0, num(r['level']))) as 0} compact />
                <Link to="/escalations">
                  {taskRef(str(r['taskType']), r['number'], r['entity'], t)}
                </Link>
                <Typography.Text type="secondary">{str(r['branch'])}</Typography.Text>
                <Typography.Text type="secondary">
                  {r['firedAt'] ? formatDateTime(String(r['firedAt'])) : dash}
                </Typography.Text>
              </Space>
            </List.Item>
          )}
        />
      )}
    </Block>
  );
}

export function MyTasks({ rows }: { rows: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.my_tasks')} testId="sec-tasks">
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => str(r['id'])}
        dataSource={rows}
        locale={{ emptyText: t('dashboards.none_open') }}
        scroll={{ x: 'max-content' }}
        columns={[
          {
            title: t('dashboards.col.requirement'),
            render: (_v, r) => <Link to="/tasks">{str(r['number'])}</Link>,
          },
          { title: t('dashboards.col.task'), render: (_v, r) => <Tag>{str(r['type'])}</Tag> },
          {
            title: t('dashboards.col.due'),
            render: (_v, r) => (
              <Typography.Text
                strong={!!r['overdue']}
                style={{ color: r['overdue'] ? statusColours.red.text : undefined }}
              >
                {dueText(r['dueInSec'] as number, t)}
              </Typography.Text>
            ),
          },
          {
            title: t('dashboards.col.brokers_to_call'),
            align: 'right',
            render: (_v, r) => nf(num(r['brokersToCall'])),
          },
        ]}
      />
    </Block>
  );
}

export function PendingConfirmations({ rows }: { rows: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.pending_conf')} testId="sec-conf">
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => str(r['id'])}
        dataSource={rows}
        locale={{ emptyText: t('dashboards.none_open') }}
        scroll={{ x: 'max-content' }}
        columns={[
          {
            title: t('dashboards.col.requirement'),
            render: (_v, r) => (
              <Link
                to={`/placements/${str(r['placementId'])}`}
              >{`${str(r['number'])} / ${str(r['lineNo'])}`}</Link>
            ),
          },
          { title: t('dashboards.col.branch'), render: (_v, r) => str(r['branch']) },
          {
            title: t('dashboards.col.reporting'),
            render: (_v, r) => (r['reportingAt'] ? formatDateTime(String(r['reportingAt'])) : dash),
          },
        ]}
      />
    </Block>
  );
}

export function MyEnquiries({ rows }: { rows: Rows }) {
  const { t } = useTranslation();
  const rates = rows.some((r) => 'bestQuotePaise' in r);
  return (
    <Block title={t('dashboards.sec.my_enquiries')} testId="sec-my-enq">
      <Table
        size="small"
        pagination={false}
        rowKey={(r) => str(r['id'])}
        dataSource={rows}
        locale={{ emptyText: t('dashboards.none_open') }}
        scroll={{ x: 'max-content' }}
        columns={[
          {
            title: t('dashboards.col.enquiry'),
            render: (_v, r) => <Link to={`/enquiries/${str(r['id'])}`}>{str(r['number'])}</Link>,
          },
          { title: t('dashboards.col.client'), render: (_v, r) => str(r['client']) },
          {
            title: t('dashboards.col.status'),
            render: (_v, r) => (
              <StatusChip
                entity="enquiry"
                status={enquiryStatusKey(r['status'] as EnquiryStatus) as never}
              />
            ),
          },
          {
            title: t('dashboards.col.quotes'),
            align: 'right',
            render: (_v, r) => nf(num(r['quotesReceived'])),
          },
          {
            title: t('dashboards.col.deadline'),
            render: (_v, r) => dueText(r['quoteDeadlineInSec'] as number | null, t),
          },
          {
            title: t('dashboards.col.rate_to_send'),
            render: (_v, r) =>
              r['rateToSend'] ? <Tag color="orange">{t('dashboards.rate_to_send')}</Tag> : dash,
          },
          ...(rates
            ? [
                {
                  title: t('dashboards.col.best_quote'),
                  align: 'right' as const,
                  render: (_v: unknown, r: Record<string, unknown>) =>
                    r['bestQuotePaise'] == null ? dash : fullInr(num(r['bestQuotePaise'])),
                },
                {
                  title: t('dashboards.col.benchmark'),
                  align: 'right' as const,
                  render: (_v: unknown, r: Record<string, unknown>) =>
                    r['benchmarkAvgPaise'] == null ? dash : fullInr(num(r['benchmarkAvgPaise'])),
                },
              ]
            : []),
        ]}
      />
    </Block>
  );
}

const HEAT: Record<string, { colour: keyof typeof statusColours }> = {
  RED: { colour: 'red' },
  AMBER: { colour: 'amber' },
  GREEN: { colour: 'green' },
};

export function HeatChip({ heat }: { heat: string }) {
  const { t } = useTranslation();
  const c = statusColours[HEAT[heat]?.colour ?? 'grey'];
  const icon = heat === 'RED' ? '\u25B2' : heat === 'AMBER' ? '\u25CF' : '\u2713';
  return (
    <Tag
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
      data-testid={`heat-${heat}`}
    >
      <span aria-hidden>{icon} </span>
      {t(`dashboards.heat.${heat}`, { defaultValue: heat })}
    </Tag>
  );
}

export function AreaBranches({ branches, regions }: { branches: Rows; regions: Rows }) {
  const { t } = useTranslation();
  return (
    <Block title={t('dashboards.sec.area')} testId="sec-area">
      <Space direction="vertical" style={{ width: '100%' }} size={16}>
        {regions.length > 1 && (
          <Table
            size="small"
            pagination={false}
            rowKey={(r) => str(r['regionId'])}
            dataSource={regions}
            scroll={{ x: 'max-content' }}
            columns={[
              { title: t('dashboards.col.region'), render: (_v, r) => str(r['name']) },
              {
                title: t('dashboards.col.branches'),
                align: 'right',
                render: (_v, r) => nf(num(r['branches'])),
              },
              {
                title: t('dashboards.col.esc_l2'),
                align: 'right',
                render: (_v, r) => nf(num(r['escalationsL2'])),
              },
              {
                title: t('dashboards.col.overdue'),
                align: 'right',
                render: (_v, r) => nf(num(r['overdue'])),
              },
              {
                title: t('dashboards.col.status'),
                render: (_v, r) => <HeatChip heat={str(r['heat'])} />,
              },
            ]}
          />
        )}
        <Table
          size="small"
          pagination={false}
          rowKey={(r) => str(r['branchId'])}
          dataSource={branches}
          scroll={{ x: 'max-content' }}
          columns={[
            { title: t('dashboards.col.branch'), render: (_v, r) => str(r['name']) },
            {
              title: t('dashboards.col.zone'),
              render: (_v, r) => <ZoneBadge name={str(r['zone'])} />,
            },
            {
              title: t('dashboards.col.status'),
              render: (_v, r) => <HeatChip heat={str(r['heat'])} />,
            },
            {
              title: t('dashboards.col.esc_l2'),
              align: 'right',
              render: (_v, r) => nf(num(r['escalationsL2'])),
            },
            {
              title: t('dashboards.col.overdue'),
              align: 'right',
              render: (_v, r) => nf(num(r['overdue'])),
            },
            {
              title: t('dashboards.col.rnu'),
              align: 'right',
              render: (_v, r) => nf(num(r['rateNotUpdated'])),
            },
            {
              title: t('dashboards.col.converted'),
              align: 'right',
              render: (_v, r) =>
                r['received'] == null
                  ? dash
                  : `${nf(num(r['converted']))}/${nf(num(r['received']))} (${fmtPct(r['conversionPct'] as number | null)})`,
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
      </Space>
    </Block>
  );
}
