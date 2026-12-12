import { EyeOutlined, KeyOutlined } from '@ant-design/icons';
import { Button, Card, Space, Table, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { handleApiError } from '@/api/errorHandler';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { RevealSecretModal } from '@/components/SecretReveal';
import { StatusChip } from '@/components/StatusChip';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDate } from '@/lib/dates';
import {
  placementTokenKeys,
  revealPlacementToken,
  usePlacementTokens,
  type PlacementTokenRow,
} from './api';

/**
 * Tokens of one placement (M15 US-M15-06): masked value, status, an eye button that shows the full token for 30 seconds (audited),
 * and, for people who may confirm placements, "Issue missing tokens". Self-contained: mount with `<PlacementTokensPanel placementId />`.
 */
export function PlacementTokensPanel({ placementId }: { placementId: string }) {
  const { t } = useTranslation();
  const canIssue = usePermission('placements.confirm');
  const tokens = usePlacementTokens(placementId);
  const [open, setOpen] = useState<PlacementTokenRow | null>(null);

  const issue = useIdempotentMutation<void, { issued: number }>({
    mutationFn: async (_v, config) =>
      (await api.post<{ issued: number }>(`/placements/${placementId}/tokens`, {}, config)).data,
    invalidate: [placementTokenKeys.list(placementId) as unknown as string[]],
    onSuccess: (r) =>
      notify.success(
        r.issued ? t('ptokens.issued', { count: r.issued }) : t('ptokens.none_missing'),
      ),
  });

  return (
    <Card
      title={t('ptokens.title')}
      extra={
        canIssue && (
          <Button
            icon={<KeyOutlined />}
            loading={issue.isPending}
            onClick={() => issue.mutate(undefined, { onError: (e) => handleApiError(e) })}
          >
            {t('ptokens.issue')}
          </Button>
        )
      }
    >
      <QueryState query={tokens} empty={{ title: t('ptokens.empty') }}>
        {(rows) => (
          <Table<PlacementTokenRow>
            size="small"
            pagination={false}
            rowKey="id"
            dataSource={rows}
            scroll={{ x: true }}
            columns={[
              { title: t('ptokens.col.line'), dataIndex: 'lineNo', render: (v) => v ?? '-' },
              {
                title: t('ptokens.col.token'),
                dataIndex: 'hint',
                render: (v: string | null) => (
                  <Typography.Text code>{v ?? t('common.dash')}</Typography.Text>
                ),
              },
              {
                title: t('ptokens.col.status'),
                dataIndex: 'status',
                render: (s: PlacementTokenRow['status']) => (
                  <StatusChip entity="quote_link_token" status={s.toLowerCase() as never} />
                ),
              },
              {
                title: t('ptokens.col.expires'),
                dataIndex: 'expiresAt',
                render: (v: string | null) => (v ? formatDate(v) : t('common.dash')),
              },
              {
                title: '',
                key: 'eye',
                render: (_: unknown, r) =>
                  r.status === 'ISSUED' ? (
                    <Space>
                      <Button
                        size="small"
                        icon={<EyeOutlined />}
                        aria-label={t('secret.show_value')}
                        title={t('secret.show_value')}
                        onClick={() => setOpen(r)}
                      />
                    </Space>
                  ) : null,
              },
            ]}
          />
        )}
      </QueryState>
      <RevealSecretModal
        open={!!open}
        title={t('secret.title_token')}
        requirePassword={false}
        onClose={() => setOpen(null)}
        reveal={() => revealPlacementToken(placementId, open!.id)}
      />
    </Card>
  );
}

export default PlacementTokensPanel;
