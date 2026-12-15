import { ClockCircleOutlined, PauseCircleOutlined, RobotOutlined } from '@ant-design/icons';
import { Space, Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { StatusChip } from '@/components/StatusChip';
import { useOptionLabel } from '@/hooks/useOptions';
import { formatDateTime } from '@/lib/dates';
import { minutesLeft, type EmailCategory, type ThreadRow } from './api';

export const statusKey = (s: string) => s.toLowerCase() as 'new';

/** Minutes as `45 min` / `2 h 10 min` (unit words from the locale). */
export function useDuration() {
  const { t } = useTranslation();
  return (min: number): string => {
    const m = Math.abs(Math.round(min));
    if (m < 60) return t('email.sla.min', { n: m });
    if (m < 24 * 60) return t('email.sla.hm', { h: Math.floor(m / 60), m: m % 60 });
    return t('email.sla.dh', { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60) });
  };
}

type SlaFields = Pick<
  ThreadRow,
  'status' | 'overdue' | 'paused' | 'slaDueAt' | 'noReplyNeeded' | 'escalationLevel'
>;

/**
 * Reply-timer badge (M18 US-M18-05): overdue (red, with icon and words), paused, due in N minutes or no timer.
 * Never colour alone: every state has an icon and a label.
 */
export function SlaBadge({ thread, now }: { thread: SlaFields; now?: number }) {
  const { t } = useTranslation();
  const dur = useDuration();
  if (thread.status === 'REPLIED' || thread.status === 'CLOSED') return null;
  if (thread.noReplyNeeded) return <Tag>{t('email.sla.no_reply_needed')}</Tag>;
  if (thread.paused)
    return (
      <Tag icon={<PauseCircleOutlined />} data-testid="sla-badge" data-state="paused">
        {t('email.sla.paused')}
      </Tag>
    );
  if (thread.overdue) {
    const late = thread.slaDueAt ? -minutesLeft(thread.slaDueAt, now) : 0;
    return (
      <span data-testid="sla-badge" data-state="overdue">
        <StatusChip entity="email_thread" status="reply_overdue" />
        {late > 0 && (
          <span style={{ marginInlineStart: 6, fontSize: 12 }}>
            {t('email.sla.late_by', { time: dur(late) })}
          </span>
        )}
      </span>
    );
  }
  if (!thread.slaDueAt) return null;
  const left = minutesLeft(thread.slaDueAt, now);
  if (left < 0)
    return (
      <span data-testid="sla-badge" data-state="overdue">
        <StatusChip entity="email_thread" status="reply_overdue" />
      </span>
    );
  if (left >= 24 * 60)
    return (
      <Tag icon={<ClockCircleOutlined />} data-testid="sla-badge" data-state="ok">
        {t('email.sla.due_at', { at: formatDateTime(thread.slaDueAt) })}
      </Tag>
    );
  return (
    <Tag
      icon={<ClockCircleOutlined />}
      color={left <= 30 ? 'warning' : undefined}
      data-testid="sla-badge"
      data-state={left <= 30 ? 'soon' : 'ok'}
    >
      {t('email.sla.due_in', { time: dur(left) })}
    </Tag>
  );
}

/** Thread status plus the urgent overlay. */
export function ThreadChips({ thread }: { thread: Pick<ThreadRow, 'status' | 'urgency'> }) {
  return (
    <Space size={4} wrap>
      <StatusChip entity="email_thread" status={statusKey(thread.status) as 'new'} />
      {thread.urgency === 'HIGH' && <StatusChip entity="email_thread" status="urgent" />}
    </Space>
  );
}

/** Category tag; the robot mark says the AI chose it (a person's choice has no mark). */
export function CategoryTag({
  category,
  byUser,
}: {
  category: EmailCategory | null;
  byUser: boolean;
}) {
  const { t } = useTranslation();
  const categoryLabel = useOptionLabel('EMAIL_CATEGORY');
  if (!category) return null;
  return (
    <Tag icon={byUser ? undefined : <RobotOutlined />} data-testid="category-tag">
      {categoryLabel(category)}
      {byUser ? '' : ` (${t('email.category.ai_short')})`}
    </Tag>
  );
}

export const senderLabel = (t: Pick<ThreadRow, 'senderName' | 'senderAddr'>): string =>
  t.senderName || t.senderAddr || '';
