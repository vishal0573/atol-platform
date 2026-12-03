import { LikeOutlined, DislikeOutlined, RobotOutlined } from '@ant-design/icons';
import { Button, Space, Tag, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { usePermission } from '@/hooks/usePermission';
import { recordOutcome, type AiOutcome } from './api';

/**
 * Frame for anything the AI produced (design 09 s6: labelled "AI suggestion", never inserted without a tap).
 * With a `requestId` the person can say whether it helped; that is posted to the outcome endpoint.
 */
export function AiSuggestion({
  title,
  requestId,
  children,
  extra,
}: {
  title?: ReactNode;
  requestId?: string | null;
  children: ReactNode;
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  const canUse = usePermission('ai.use');
  const [sent, setSent] = useState<AiOutcome | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (outcome: AiOutcome) => {
    if (!requestId || busy) return;
    setBusy(true);
    try {
      await recordOutcome(requestId, outcome);
      setSent(outcome);
      notify.success(t('ai.outcome.recorded'));
    } catch (e) {
      notify.error(toAppError(e).detail ?? t('err.unknown'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="ai-suggestion"
      style={{
        border: '1px dashed var(--status-indigo-solid)',
        background: 'var(--status-indigo-bg)',
        borderRadius: 8,
        padding: 12,
      }}
    >
      <Space wrap size={8} style={{ marginBottom: 8 }}>
        <Tag icon={<RobotOutlined />} color="processing">
          {t('ai.suggestion.label')}
        </Tag>
        {title && <Typography.Text strong>{title}</Typography.Text>}
      </Space>
      <div>{children}</div>
      <Space wrap size={8} style={{ marginTop: 8 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t('ai.suggestion.check')}
        </Typography.Text>
        {requestId && canUse && !sent && (
          <>
            <Button
              size="small"
              icon={<LikeOutlined />}
              loading={busy}
              onClick={() => void send('ACCEPTED')}
            >
              {t('ai.outcome.useful')}
            </Button>
            <Button
              size="small"
              icon={<DislikeOutlined />}
              disabled={busy}
              onClick={() => void send('REJECTED')}
            >
              {t('ai.outcome.not_useful')}
            </Button>
          </>
        )}
        {sent && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t(`ai.outcome.done_${sent.toLowerCase()}`)}
          </Typography.Text>
        )}
        {extra}
      </Space>
    </div>
  );
}
