import {
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  LinkOutlined,
  LockFilled,
  WifiOutlined,
} from '@ant-design/icons';
import { Button, Skeleton, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { statusColours, type StatusColour } from '@/theme';
import { isRetryableProblem, type LinkProblem } from './publicApi';

const PROBLEM_LOOK: Record<LinkProblem, { colour: StatusColour; icon: ReactNode }> = {
  invalid: { colour: 'red', icon: <LinkOutlined /> },
  expired: { colour: 'amber', icon: <ClockCircleFilled /> },
  used: { colour: 'grey', icon: <CheckCircleFilled /> },
  closed: { colour: 'grey', icon: <LockFilled /> },
  network: { colour: 'amber', icon: <WifiOutlined /> },
  error: { colour: 'red', icon: <ExclamationCircleFilled /> },
};

/** One big message: icon + colour + text, one job per screen. */
export function PublicMessage({
  colour,
  icon,
  title,
  children,
  actions,
  testId,
}: {
  colour: StatusColour;
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  testId?: string;
}) {
  const c = statusColours[colour];
  return (
    <section
      data-testid={testId}
      role="status"
      style={{
        background: c.tint,
        border: `2px solid ${c.solid}`,
        borderRadius: 16,
        padding: 24,
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <span aria-hidden style={{ fontSize: 56, color: c.solid, lineHeight: 1 }}>
        {icon}
      </span>
      <Typography.Title level={3} style={{ margin: 0, color: c.text }}>
        {title}
      </Typography.Title>
      {children && <div style={{ color: c.text, fontSize: 18 }}>{children}</div>}
      {actions}
    </section>
  );
}

/** Invalid / expired / used / closed link, network trouble or an unexpected failure. */
export function ProblemState({ problem, onRetry }: { problem: LinkProblem; onRetry?: () => void }) {
  const { t } = useTranslation();
  const look = PROBLEM_LOOK[problem];
  return (
    <PublicMessage
      testId={`public-problem-${problem}`}
      colour={look.colour}
      icon={look.icon}
      title={t(`public.problem.${problem}.title`)}
      actions={
        onRetry && isRetryableProblem(problem) ? (
          <Button type="primary" size="large" style={{ minHeight: 52 }} onClick={onRetry}>
            {t('public.retry')}
          </Button>
        ) : undefined
      }
    >
      {t(`public.problem.${problem}.body`)}
    </PublicMessage>
  );
}

/** Success screen ("Quote sent", "Thank you"). */
export function DoneState({
  title,
  body,
  children,
  hint,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  hint: string;
}) {
  return (
    <PublicMessage testId="public-done" colour="green" icon={<CheckCircleFilled />} title={title}>
      <p style={{ margin: 0 }}>{body}</p>
      {children}
      <p style={{ margin: '12px 0 0', fontSize: 16 }}>{hint}</p>
    </PublicMessage>
  );
}

/** "Not sent" notice kept next to the form so the vendor can press the same button again. */
export function NotSentNotice({
  title,
  body,
  offline,
}: {
  title: string;
  body: string;
  offline?: boolean;
}) {
  const c = statusColours.amber;
  return (
    <div
      role="alert"
      data-testid="public-not-sent"
      style={{
        background: c.tint,
        border: `2px solid ${c.solid}`,
        borderRadius: 12,
        padding: 12,
        display: 'flex',
        gap: 12,
        color: c.text,
        fontSize: 16,
      }}
    >
      <span aria-hidden style={{ fontSize: 28, color: c.solid }}>
        {offline ? <WifiOutlined /> : <CloseCircleFilled />}
      </span>
      <div>
        <strong>{title}</strong>
        <div>{body}</div>
      </div>
    </div>
  );
}

export function PublicLoading() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('public.loading')} data-testid="public-loading">
      <Skeleton active paragraph={{ rows: 6 }} />
    </div>
  );
}
