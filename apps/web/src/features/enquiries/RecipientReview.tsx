import { BankOutlined, TeamOutlined, UndoOutlined, UserDeleteOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, List, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useBp } from '@/hooks/useBp';
import type { Recipient, RecipientPreview } from './api';
import { SourceTag } from './SourceTag';
import { formatMobile } from '@/lib/phone';

const WARNING_TYPE: Record<string, 'warning' | 'info' | 'error'> = {
  NO_VENDOR_MATCH: 'warning',
  MATCHING_UNAVAILABLE: 'warning',
  NO_ORIGIN_BRANCH: 'warning',
  RECIPIENT_LIMIT: 'info',
};

export interface RecipientReviewProps {
  preview: RecipientPreview;
  /** Keys the user took out of the list before sending. */
  removed: ReadonlySet<string>;
  onToggle: (key: string) => void;
  disabled?: boolean;
}

/** Who will receive the requirement, why, and a way to take people out before sending (W-ENQ-05, W-PLC-02). */
export function RecipientReview({ preview, removed, onToggle, disabled }: RecipientReviewProps) {
  const { t } = useTranslation();
  const bp = useBp();
  const internal = preview.recipients.filter((r) => r.kind !== 'VENDOR');
  const vendors = preview.recipients.filter((r) => r.kind === 'VENDOR');
  const sending = preview.recipients.length - removed.size;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Typography.Text strong aria-live="polite" data-testid="recipient-count">
        {t('enq.recipients.summary', { count: sending, removed: removed.size })}
      </Typography.Text>

      {preview.warnings.map((w) => (
        <Alert
          key={w}
          showIcon
          type={WARNING_TYPE[w] ?? 'warning'}
          message={t(`enq.warning.${w}`, { defaultValue: w })}
        />
      ))}
      {!preview.vendorsAllowed && (
        <Alert showIcon type="info" message={t('enq.recipients.no_brokers')} />
      )}
      {preview.ownFleetOffers.length > 0 && (
        <Alert
          showIcon
          type="success"
          message={t('enq.recipients.own_fleet', { count: preview.ownFleetOffers.length })}
        />
      )}

      <Card
        size="small"
        title={
          <Space>
            <BankOutlined />
            {t('enq.recipients.internal')}
          </Space>
        }
      >
        <RecipientList
          rows={internal}
          removed={removed}
          onToggle={onToggle}
          disabled={disabled}
          large={bp === 'xs'}
        />
      </Card>

      {preview.vendorsAllowed && (
        <Card
          size="small"
          title={
            <Space>
              <TeamOutlined />
              {t('enq.recipients.vendors')}
            </Space>
          }
        >
          <RecipientList
            rows={vendors}
            removed={removed}
            onToggle={onToggle}
            disabled={disabled}
            large={bp === 'xs'}
          />
        </Card>
      )}
    </Space>
  );
}

function RecipientList({
  rows,
  removed,
  onToggle,
  disabled,
  large,
}: {
  rows: Recipient[];
  removed: ReadonlySet<string>;
  onToggle: (key: string) => void;
  disabled?: boolean;
  large: boolean;
}) {
  const { t } = useTranslation();
  return (
    <List
      size="small"
      dataSource={rows}
      locale={{ emptyText: t('enq.recipients.none') }}
      renderItem={(r) => {
        const gone = removed.has(r.key);
        const reasons = r.matchTrace?.reasons ?? (r.reason ? [r.reason] : []);
        return (
          <List.Item
            key={r.key}
            data-testid="recipient-row"
            data-removed={gone ? 'true' : 'false'}
            actions={[
              <Button
                key="toggle"
                size={large ? 'large' : 'small'}
                danger={!gone}
                icon={gone ? <UndoOutlined /> : <UserDeleteOutlined />}
                disabled={disabled}
                onClick={() => onToggle(r.key)}
                aria-label={t(
                  gone ? 'enq.recipients.restore_named' : 'enq.recipients.remove_named',
                  {
                    name: r.label,
                  },
                )}
              >
                {t(gone ? 'enq.recipients.restore' : 'enq.recipients.remove')}
              </Button>,
            ]}
          >
            <Flex vertical gap={4} style={{ minWidth: 0, opacity: gone ? 0.55 : 1 }}>
              <Typography.Text strong delete={gone} style={{ overflowWrap: 'anywhere' }}>
                {r.label}
              </Typography.Text>
              <Space size={[4, 4]} wrap>
                {r.source && <SourceTag source={r.source} />}
                {reasons.map((m) => (
                  <Tag key={m}>{t(`enq.match.${m}`, { defaultValue: m })}</Tag>
                ))}
                {r.matchTrace?.approved && <Tag>{t('enq.match.APPROVED')}</Tag>}
                <Typography.Text type="secondary">
                  {t(`enq.channel.${r.channel}`, { defaultValue: r.channel })}
                  {r.mobile ? ` · ${formatMobile(r.mobile)}` : ''}
                </Typography.Text>
                {gone && <Tag>{t('enq.recipients.removed')}</Tag>}
              </Space>
            </Flex>
          </List.Item>
        );
      }}
    />
  );
}
