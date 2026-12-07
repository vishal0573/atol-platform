import { WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Flex,
  Space,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { RecordHistoryButton } from '@/features/audit/RecordHistory';
import { EscalationBadge } from '@/components/EscalationBadge';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { POLL_MS } from '@/features/enquiries/api';
import { PriorityTag } from '@/features/enquiries/shared';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import type { EscalationLevel } from '@/theme';
import { requirementPath, taskKeys, useTask, type TaskDetail, type TaskEscalation } from './api';
import { ReassignTag } from './ReassignTag';
import { TaskActionBar } from './TaskActions';
import { statusKey, useTaskLive } from './TasksPage';
import { TimerChip } from './timer';

const levelOf = (n: number) => Math.min(4, Math.max(0, n)) as EscalationLevel;

/** T-ESC-02 / W-ESC-03: one task with its clock, actions, escalation ladder and history. */
export default function TaskDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { connected } = useTaskLive();
  const query = useTask(id, connected ? false : POLL_MS);
  return (
    <PageContainer
      title={query.data ? t(`tasks.type.${query.data.type}`) : t('tasks.detail.title')}
      extra={query.data ? <RecordHistoryButton entity="Task" id={query.data.id} /> : undefined}
      breadcrumb={{
        items: [
          { title: <Link to="/tasks">{t('tasks.title')}</Link> },
          { title: query.data ? t(`tasks.type.${query.data.type}`) : '' },
        ],
      }}
    >
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(task) => <Detail task={task} fetchedAt={query.dataUpdatedAt} />}
      </QueryState>
    </PageContainer>
  );
}

function Detail({ task, fetchedAt }: { task: TaskDetail; fetchedAt: number }) {
  const { t } = useTranslation();
  const dash = t('common.dash');
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {task.overdue && (
        <Alert
          type="error"
          showIcon
          icon={<WarningOutlined />}
          message={t('tasks.detail.overdue')}
        />
      )}
      {task.reassignFlaggedAt && (
        <Alert type="warning" showIcon message={t('tasks.detail.flagged')} />
      )}
      <Card size="small">
        <Flex justify="space-between" wrap gap={12} align="start">
          <Space wrap>
            <StatusChip entity="task" status={statusKey(task.status)} />
            {task.escalationLevel > 0 && <EscalationBadge level={levelOf(task.escalationLevel)} />}
            <ReassignTag task={task} />
            <PriorityTag priority={task.priority} />
            <TimerChip task={task} fetchedAt={fetchedAt} />
            {task.status === 'OPEN' && task.ackRemainingSec !== null && (
              <TimerChip task={task} fetchedAt={fetchedAt} which="ack" />
            )}
          </Space>
          <TaskActionBar task={task} />
        </Flex>
        <Descriptions
          style={{ marginTop: 16 }}
          size="small"
          column={{ xs: 1, md: 2, xl: 3 }}
          items={[
            {
              key: 'req',
              label: t('tasks.field.requirement'),
              children: task.requirement ? (
                <Link to={requirementPath(task.requirement)}>
                  {task.requirement.number ?? t(`tasks.kind.${task.requirement.kind}`)}
                </Link>
              ) : (
                dash
              ),
            },
            { key: 'branch', label: t('tasks.field.branch'), children: task.branch.name },
            { key: 'assignee', label: t('tasks.field.assignee'), children: task.assignee.name },
            { key: 'backup', label: t('tasks.field.backup'), children: task.backup?.name ?? dash },
            {
              key: 'ackDue',
              label: t('tasks.field.ack_due'),
              children: task.ackDueAt ? formatDateTime(task.ackDueAt) : dash,
            },
            { key: 'due', label: t('tasks.field.due'), children: formatDateTime(task.dueAt) },
            {
              key: 'ackAt',
              label: t('tasks.field.acknowledged'),
              children: task.acknowledgedAt
                ? `${formatDateTime(task.acknowledgedAt)}${task.acknowledgedBy ? `, ${task.acknowledgedBy.name}` : ''}`
                : dash,
            },
            {
              key: 'created',
              label: t('tasks.field.created'),
              children: formatDateTime(task.createdAt),
            },
          ]}
        />
      </Card>
      <Tabs
        items={[
          {
            key: 'esc',
            label: `${t('tasks.tab.escalations')} (${task.escalations.length})`,
            children: <EscalationTimeline task={task} />,
          },
          {
            key: 'events',
            label: `${t('tasks.tab.history')} (${task.events.length})`,
            children: <EventTimeline task={task} />,
          },
        ]}
      />
    </Space>
  );
}

function EscalationTimeline({ task }: { task: TaskDetail }) {
  const { t } = useTranslation();
  const mayAck = usePermission('tasks.ack'); // POST /tasks/:id/escalations/:level/acknowledge
  const ack = useIdempotentMutation<TaskEscalation, unknown>({
    mutationFn: async (e, config) =>
      (await api.post(`/tasks/${task.id}/escalations/${e.level}/acknowledge`, {}, config)).data,
    invalidate: [taskKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('tasks.msg.escalation_acked')),
  });
  if (task.escalations.length === 0)
    return <Typography.Text type="secondary">{t('tasks.empty.escalations')}</Typography.Text>;
  return (
    <Timeline
      items={task.escalations.map((e) => ({
        key: e.id,
        children: (
          <Space direction="vertical" size={2}>
            <Space wrap>
              <EscalationBadge level={levelOf(e.level)} />
              <Typography.Text type="secondary">{formatDateTime(e.firedAt)}</Typography.Text>
            </Space>
            <span>
              {t('tasks.esc.to', { name: e.targetEmployee.name })} ·{' '}
              {t(`tasks.reason.${e.reason}`, { defaultValue: e.reason })}
            </span>
            {e.acknowledgedAt ? (
              <Tag color="success">
                {t('tasks.esc.acked', {
                  name: e.acknowledgedBy?.name ?? dashName(t),
                  at: formatDateTime(e.acknowledgedAt),
                })}
              </Tag>
            ) : (
              mayAck &&
              e.level > 0 && (
                <Button size="small" loading={ack.isPending} onClick={() => ack.mutate(e)}>
                  {t('tasks.esc.acknowledge')}
                </Button>
              )
            )}
          </Space>
        ),
      }))}
    />
  );
}

const dashName = (t: (k: string) => string) => t('common.dash');

function EventTimeline({ task }: { task: TaskDetail }) {
  const { t } = useTranslation();
  if (task.events.length === 0)
    return <Typography.Text type="secondary">{t('tasks.empty.events')}</Typography.Text>;
  return (
    <Timeline
      items={task.events.map((e) => {
        const reason = typeof e.data?.['reason'] === 'string' ? (e.data['reason'] as string) : null;
        return {
          key: e.id,
          children: (
            <Space direction="vertical" size={0}>
              <strong>{t(`tasks.event.${e.event}`, { defaultValue: e.event })}</strong>
              <Typography.Text type="secondary">
                {formatDateTime(e.createdAt)}
                {e.actorName ? ` · ${e.actorName}` : ` · ${t('tasks.event.system')}`}
              </Typography.Text>
              {reason && <span>{reason}</span>}
            </Space>
          ),
        };
      })}
    />
  );
}
