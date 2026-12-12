import { Alert, Flex, List, Space, Tag, Timeline, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { SourceTag } from '@/features/enquiries/SourceTag';
import { humanize } from '@/features/enquiries/shared';
import { formatDateTime } from '@/lib/dates';
import { usePlacementRecipients, usePlacementTimeline } from './api';

export function RecipientsTab({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = usePlacementRecipients(id);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => (d.preview ? false : d.data.length === 0)}
      empty={{ title: t('enq.recipients.none_sent') }}
    >
      {(d) =>
        d.preview ? (
          <Alert type="info" showIcon message={t('enq.recipients.not_sent_yet')} />
        ) : (
          <List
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

export function TimelineTab({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = usePlacementTimeline(id);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.data.length === 0}
      empty={{ title: t('enq.timeline.none') }}
    >
      {(d) => (
        <Timeline
          items={d.data.map((r) => ({
            key: r.id,
            children: (
              <Flex vertical>
                <Typography.Text strong>
                  {r.entity === 'PlacementAllocation' ? `${t('plc.timeline.line')}: ` : ''}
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
