import { ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Skeleton, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { ErrorState } from '@/components/ErrorState';
import { usePermission } from '@/hooks/usePermission';
import { formatDate } from '@/lib/dates';
import {
  aiKeys,
  generateBriefing,
  useBriefing,
  type BriefingBullet,
  type BriefingContent,
} from './api';
import { AiSuggestion } from './AiSuggestion';

const refPath = (ref: { type: string; id: string }): string | null =>
  ref.type === 'EmailThread' ? `/email/${ref.id}` : ref.type === 'Task' ? '/work' : null;

function Bullet({ b, map }: { b: BriefingBullet; map: BriefingContent['refMap'] }) {
  return (
    <li>
      {b.text}{' '}
      {b.refs.map((r) => {
        const path = map[r] ? refPath(map[r]) : null;
        return path ? (
          <Link key={r} to={path}>
            <Tag style={{ cursor: 'pointer' }}>{r}</Tag>
          </Link>
        ) : (
          <Tag key={r}>{r}</Tag>
        );
      })}
    </li>
  );
}

/**
 * Daily briefing card for the home screen (M19 US-M19-04, ATOL-513). Needs `ai.briefing`; hidden without it. When AI
 * is off or over budget the server returns a plain list of the same figures, which is labelled as such.
 */
export function BriefingCard({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const allowed = usePermission('ai.briefing');
  const qc = useQueryClient();
  const q = useBriefing(allowed);
  const [busy, setBusy] = useState(false);
  if (!allowed) return null;

  const run = async (force: boolean) => {
    setBusy(true);
    try {
      await generateBriefing(force);
      await qc.invalidateQueries({ queryKey: aiKeys.briefing });
    } catch (e) {
      notify.error(toAppError(e).detail ?? t('err.unknown'));
    } finally {
      setBusy(false);
    }
  };

  const title = (
    <Space>
      <ThunderboltOutlined />
      {t('ai.briefing.title')}
    </Space>
  );

  if (q.isPending)
    return (
      <Card title={title} data-testid="briefing-card">
        <Skeleton active paragraph={{ rows: 3 }} />
      </Card>
    );
  if (q.isError)
    return (
      <Card title={title} data-testid="briefing-card">
        <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
      </Card>
    );

  const b = q.data;
  return (
    <Card
      title={title}
      data-testid="briefing-card"
      extra={
        b && (
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={busy}
            onClick={() => void run(true)}
          >
            {t('ai.briefing.refresh')}
          </Button>
        )
      }
    >
      {!b ? (
        <Space direction="vertical">
          <Typography.Text type="secondary">{t('ai.briefing.none')}</Typography.Text>
          <Button type="primary" loading={busy} onClick={() => void run(false)}>
            {t('ai.briefing.generate')}
          </Button>
        </Space>
      ) : (
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Typography.Text type="secondary">{formatDate(b.forDate)}</Typography.Text>
          {b.source === 'PLAIN' && <Alert type="info" showIcon message={t('ai.briefing.plain')} />}
          <Typography.Title level={5} style={{ margin: 0 }}>
            {b.content.headline}
          </Typography.Title>
          {(compact ? b.content.sections.slice(0, 2) : b.content.sections).map((s) => (
            <div key={s.title}>
              <Typography.Text strong>{s.title}</Typography.Text>
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {s.bullets.map((x) => (
                  <Bullet key={x.text} b={x} map={b.content.refMap} />
                ))}
              </ul>
            </div>
          ))}
          {!!b.content.suggested_actions?.length && (
            <AiSuggestion title={t('ai.briefing.actions')} requestId={b.aiRequestId}>
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {b.content.suggested_actions.map((x) => (
                  <Bullet key={x.text} b={x} map={b.content.refMap} />
                ))}
              </ul>
            </AiSuggestion>
          )}
          {compact && <Link to="/briefing">{t('ai.briefing.open')}</Link>}
        </Space>
      )}
    </Card>
  );
}
