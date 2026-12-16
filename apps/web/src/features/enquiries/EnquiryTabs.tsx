import {
  Alert,
  Button,
  Flex,
  List,
  Progress,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { useTranslation } from 'react-i18next';
import { SwapRightOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { RateCell } from '@/components/RateCell';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { formatDateTime } from '@/lib/dates';
import { QuoteGridTab } from '@/features/quotes/QuoteGrid';
import {
  useEnquiryRecipients,
  useEnquiryTimeline,
  type Enquiry,
  type EnquiryLine,
  type SentRecipient,
  type TimelineRow,
} from './api';
import { AttachmentsTab } from './AttachmentsTab';
import { CargoTag } from './CargoTag';
import { SourceTag } from './SourceTag';
import { humanize } from './shared';
import type { EnquiryDetailCtl } from './useEnquiryDetail';

/** Lines, quotes, recipients, placements, attachments and timeline of the enquiry. */
export function EnquiryTabs({ c }: { c: EnquiryDetailCtl }) {
  const { e, t, canClientRate, canQuotes } = c;
  return (
    <Tabs
      items={[
        {
          key: 'lines',
          label: t('enq.tab.lines'),
          children: <LinesTab e={e} canTarget={canClientRate} />,
        },
        ...(canQuotes
          ? [
              {
                key: 'quotes',
                label: t('quotes.tab'),
                children: <QuoteGridTab kind="enquiry" id={e.id} />,
              },
            ]
          : []),
        {
          key: 'recipients',
          label: t('enq.tab.recipients'),
          children: <RecipientsTab id={e.id} status={e.status} />,
        },
        {
          key: 'placements',
          label: t('enq.tab.placements', { count: e.placements.length }),
          children: <PlacementsTab e={e} />,
        },
        {
          key: 'attachments',
          label: t('enq.tab.attachments', { count: e.attachments?.length ?? 0 }),
          children: <AttachmentsTab enquiryId={e.id} items={e.attachments ?? []} />,
        },
        { key: 'timeline', label: t('enq.tab.timeline'), children: <TimelineTab id={e.id} /> },
      ]}
    />
  );
}

function LinesTab({ e, canTarget }: { e: Enquiry; canTarget: boolean }) {
  const { t } = useTranslation();
  const showTarget = canTarget && e.enquiryLines.some((l) => l.targetRatePaise !== undefined);
  return (
    <Table<EnquiryLine>
      size="small"
      rowKey="id"
      pagination={false}
      dataSource={e.enquiryLines}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: t('enq.lines.none') }}
      columns={[
        { title: '#', dataIndex: 'lineNo', width: 48 },
        {
          title: t('enq.field.route'),
          render: (_v, l) => (
            <span>
              {l.route.origin.name} <SwapRightOutlined aria-hidden /> {l.route.destination.name}
            </span>
          ),
        },
        {
          title: t('enq.field.vehicle_type'),
          render: (_v, l) => (
            <Space direction="vertical" size={2}>
              <span>{l.vehicleType.name}</span>
              <CargoTag value={l} showSize />
              {l.weightT != null && (
                <Typography.Text type="secondary">
                  {t('enq.cargo.weight_value', { value: Number(l.weightT) })}
                </Typography.Text>
              )}
            </Space>
          ),
        },
        {
          title: t('enq.field.vehicles'),
          render: (_v, l) => (
            <Space direction="vertical" size={0} style={{ minWidth: 120 }}>
              <span>{t('enq.lines.converted', { done: l.convertedQty, total: l.qty })}</span>
              <Progress
                percent={Math.round((l.convertedQty / Math.max(1, l.qty)) * 100)}
                showInfo={false}
                size="small"
                aria-label={t('enq.lines.converted', { done: l.convertedQty, total: l.qty })}
              />
            </Space>
          ),
        },
        {
          title: t('enq.field.loading_at'),
          render: (_v, l) => (l.loadingAt ? formatDateTime(l.loadingAt) : t('common.dash')),
        },
        { title: t('enq.field.material'), render: (_v, l) => l.material ?? t('common.dash') },
        ...(showTarget
          ? [
              {
                title: t('enq.field.target_rate'),
                align: 'right' as const,
                render: (_v: unknown, l: EnquiryLine) => (
                  <RateCell paise={l.targetRatePaise ?? null} />
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

function RecipientsTab({ id, status }: { id: string; status: string }) {
  const { t } = useTranslation();
  const query = useEnquiryRecipients(id);
  const draft = status === 'DRAFT' || status === 'SCHEDULED';
  return (
    <QueryState
      query={query}
      isEmpty={(d) => (d.preview ? false : d.data.length === 0)}
      empty={{ title: t('enq.recipients.none_sent') }}
    >
      {(d) =>
        d.preview ? (
          <Alert
            type="info"
            showIcon
            message={t('enq.recipients.not_sent_yet')}
            action={
              draft ? (
                <Link to={`/enquiries/${id}/post`}>
                  <Button size="small">{t('enq.action.review_post')}</Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <List<SentRecipient>
            dataSource={d.data}
            renderItem={(r) => (
              <List.Item key={r.id}>
                <Flex vertical gap={4}>
                  <Typography.Text strong>
                    {r.vendor?.firm ?? r.branch?.name ?? r.employee?.name}
                  </Typography.Text>
                  <Space wrap size={[4, 4]}>
                    {r.source && <SourceTag source={r.source} />}
                    <Tag>{t(`enq.kind.${r.kind}`)}</Tag>
                    <Typography.Text type="secondary">
                      {t(`enq.delivery.${r.deliveryStatus}`, {
                        defaultValue: humanize(r.deliveryStatus),
                      })}
                    </Typography.Text>
                  </Space>
                </Flex>
              </List.Item>
            )}
          />
        )
      }
    </QueryState>
  );
}

function PlacementsTab({ e }: { e: Enquiry }) {
  const { t } = useTranslation();
  if (e.placements.length === 0)
    return <Typography.Text type="secondary">{t('enq.placements.none')}</Typography.Text>;
  return (
    <List
      dataSource={e.placements}
      renderItem={(p) => (
        <List.Item key={p.id}>
          <Space wrap>
            <Link to={`/placements/${p.id}`}>{p.number}</Link>
            <StatusChip entity="placement" status={p.status.toLowerCase() as 'posted'} />
            <Typography.Text type="secondary">
              {t('enq.placements.qty', { count: p.qtyRequired })}
            </Typography.Text>
          </Space>
        </List.Item>
      )}
    />
  );
}

function TimelineTab({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = useEnquiryTimeline(id);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.data.length === 0}
      empty={{ title: t('enq.timeline.none') }}
    >
      {(d) => (
        <Timeline
          items={d.data.map((r: TimelineRow) => ({
            key: r.id,
            children: (
              <Flex vertical>
                <Typography.Text strong>
                  {t(`enq.timeline.${r.action}`, { defaultValue: humanize(r.action) })}
                </Typography.Text>
                <Typography.Text type="secondary">{formatDateTime(r.at)}</Typography.Text>
                {r.reason && <Typography.Text>{r.reason}</Typography.Text>}
              </Flex>
            ),
          }))}
        />
      )}
    </QueryState>
  );
}
