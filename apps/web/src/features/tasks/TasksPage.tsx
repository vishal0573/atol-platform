import { WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Checkbox, Segmented, Select, Space, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { EscalationBadge } from '@/components/EscalationBadge';
import { ListToolbar } from '@/components/ListToolbar';
import { StatusChip } from '@/components/StatusChip';
import { POLL_MS, useBranchLookup } from '@/features/enquiries/api';
import { useLiveEvents } from '@/features/enquiries/live';
import { toOptions } from '@/features/org/ui';
import { useBp } from '@/hooks/useBp';
import { useListParams } from '@/hooks/useListParams';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import type { EscalationLevel } from '@/theme';
import {
  TASK_STATUSES,
  TASK_TYPES,
  requirementPath,
  taskKeys,
  useTaskList,
  type Task,
} from './api';
import { TaskActionBar } from './TaskActions';
import { ReassignTag } from './ReassignTag';
import { TimerChip } from './timer';

export const TASK_EVENTS = [
  'task.created',
  'task.updated',
  'task.reminder',
  'task.escalated',
  'task.reassigned',
  'escalation.raised',
] as const;

/** Refetch task queries on any task hint; REST stays the truth (socket down: poll). */
export function useTaskLive(): { connected: boolean } {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: taskKeys.all });
  return useLiveEvents(Object.fromEntries(TASK_EVENTS.map((e) => [e, refresh])), refresh);
}

export const statusKey = (s: Task['status']) => s.toLowerCase() as 'open';
const levelOf = (n: number) => Math.min(4, Math.max(0, n)) as EscalationLevel;

/** W-ESC-01 / D-ESC-01: my tasks and (for managers) my team's tasks, overdue first. */
export default function TasksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const bp = useBp();
  const isManager = usePermission('tasks.reassign');
  // the "needs reassignment" link of the notification lands on the team's tasks: the owner who left has none of their own
  const wantsTeam = sp.get('scope') === 'team' || sp.get('flagged') === 'true';
  const scope: 'mine' | 'team' = wantsTeam && isManager ? 'team' : 'mine';
  // `/tasks?flagged=true` (the notification link) opens with the filter on
  const lp = useListParams({ flagged: sp.get('flagged') === 'true' ? 'true' : undefined });
  const branches = useBranchLookup();
  const { connected } = useTaskLive();
  const params = { ...lp.params, [scope]: true };
  const query = useTaskList(params, connected ? false : POLL_MS);
  const fetchedAt = query.dataUpdatedAt;

  const statusFilter = lp.filters.status?.split(',').filter(Boolean) ?? [];
  const typeFilter = lp.filters.type?.split(',').filter(Boolean) ?? [];

  const columns: AdminColumn<Task>[] = [
    {
      key: 'task',
      title: t('tasks.field.task'),
      card: 'title',
      render: (x) => <Link to={`/tasks/${x.id}`}>{t(`tasks.type.${x.type}`)}</Link>,
      renderTable: (x) => (
        <Space direction="vertical" size={2}>
          <Link to={`/tasks/${x.id}`}>{t(`tasks.type.${x.type}`)}</Link>
          {x.requirement && (
            <Typography.Text type="secondary">
              {x.requirement.number ?? t('common.dash')}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      key: 'status',
      title: t('tasks.field.status'),
      card: 'badge',
      hideInTable: true,
      render: (x) => (
        <Space size={4} wrap style={{ justifyContent: 'flex-end' }}>
          <StatusChip entity="task" status={statusKey(x.status)} />
          {x.escalationLevel > 0 && <EscalationBadge level={levelOf(x.escalationLevel)} compact />}
          <ReassignTag task={x} />
        </Space>
      ),
    },
    {
      key: 'req',
      title: t('tasks.field.requirement'),
      hideInTable: true,
      hideInCard: (x) => !x.requirement?.number,
      render: (x) =>
        x.requirement ? (
          <Link to={requirementPath(x.requirement)} onClick={(e) => e.stopPropagation()}>
            {x.requirement.number ?? t('common.dash')}
          </Link>
        ) : (
          t('common.dash')
        ),
    },
    {
      key: 'state',
      title: t('tasks.field.status'),
      priority: 1,
      // the card already shows the status chip and level in its header; only "overdue" is added there
      hideInCard: (x) => !x.overdue,
      render: () => (
        <Typography.Text type="danger" strong>
          <WarningOutlined /> {t('tasks.overdue')}
        </Typography.Text>
      ),
      renderTable: (x) => (
        <Space direction="vertical" size={2}>
          <StatusChip entity="task" status={statusKey(x.status)} />
          <Space size={4} wrap>
            {x.overdue && (
              <Typography.Text type="danger" strong>
                <WarningOutlined /> {t('tasks.overdue')}
              </Typography.Text>
            )}
            {x.escalationLevel > 0 && (
              <EscalationBadge level={levelOf(x.escalationLevel)} compact />
            )}
            <ReassignTag task={x} />
          </Space>
        </Space>
      ),
    },
    {
      key: 'timer',
      title: t('tasks.field.time_left'),
      render: (x) => (
        <Space direction="vertical" size={2}>
          <TimerChip task={x} fetchedAt={fetchedAt} />
          {bp !== 'sm' && x.status === 'OPEN' && x.ackRemainingSec !== null && (
            <TimerChip task={x} fetchedAt={fetchedAt} which="ack" />
          )}
        </Space>
      ),
    },
    {
      key: 'due',
      title: t('tasks.field.due'),
      priority: 3,
      render: (x) => formatDateTime(x.dueAt),
    },
    {
      key: 'who',
      title: `${t('tasks.field.assignee')} / ${t('tasks.field.branch')}`,
      priority: 2,
      render: (x) => (
        <Space direction="vertical" size={0}>
          <span>{x.assignee.name}</span>
          <Typography.Text type="secondary">{x.branch.name}</Typography.Text>
        </Space>
      ),
    },
    {
      key: 'actions',
      title: t('tasks.field.actions'),
      card: 'actions',
      width: 260,
      render: (x) => <TaskActionBar task={x} compact />,
    },
  ];

  return (
    <PageContainer title={t('tasks.title')}>
      {isManager && (
        <Segmented
          block
          style={{ marginBottom: 16, maxWidth: 360 }}
          value={scope}
          onChange={(v) => {
            const next = new URLSearchParams(sp);
            if (v === 'team') next.set('scope', 'team');
            else next.delete('scope');
            setSp(next, { replace: true });
          }}
          options={[
            { value: 'mine', label: t('tasks.scope.mine') },
            { value: 'team', label: t('tasks.scope.team') },
          ]}
          aria-label={t('tasks.scope.label')}
        />
      )}
      <ListToolbar>
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          value={statusFilter}
          onChange={(v: string[]) => lp.setFilter('status', v.length ? v.join(',') : undefined)}
          options={TASK_STATUSES.map((s) => ({
            value: s,
            label: t(`status.task.${statusKey(s)}`),
          }))}
          placeholder={t('tasks.field.status')}
          aria-label={t('tasks.field.status')}
          style={{ width: 200 }}
        />
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          value={typeFilter}
          onChange={(v: string[]) => lp.setFilter('type', v.length ? v.join(',') : undefined)}
          options={TASK_TYPES.map((s) => ({ value: s, label: t(`tasks.type.${s}`) }))}
          placeholder={t('tasks.field.type')}
          aria-label={t('tasks.field.type')}
          style={{ width: 200 }}
        />
        <Select
          allowClear
          value={lp.filters.minLevel}
          onChange={(v) => lp.setFilter('minLevel', v)}
          options={[1, 2, 3, 4].map((n) => ({
            value: String(n),
            label: t('tasks.filter.level_min', { n }),
          }))}
          placeholder={t('tasks.filter.level')}
          aria-label={t('tasks.filter.level')}
          style={{ width: 170 }}
        />
        {scope === 'team' && (
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            value={lp.filters.branchId}
            onChange={(v) => lp.setFilter('branchId', v)}
            options={toOptions(branches.data)}
            placeholder={t('tasks.field.branch')}
            aria-label={t('tasks.field.branch')}
            style={{ width: 170 }}
          />
        )}
        <Checkbox
          checked={lp.filters.overdue === 'true'}
          onChange={(e) => lp.setFilter('overdue', e.target.checked ? 'true' : undefined)}
        >
          {t('tasks.filter.overdue')}
        </Checkbox>
        <Checkbox
          checked={lp.filters.flagged === 'true'}
          onChange={(e) => lp.setFilter('flagged', e.target.checked ? 'true' : undefined)}
        >
          {t('tasks.filter.flagged')}
        </Checkbox>
      </ListToolbar>
      <AdminTable
        ariaLabel={t('tasks.title')}
        query={query}
        columns={columns}
        rowKey={(x) => x.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        onRowClick={(x) => navigate(`/tasks/${x.id}`)}
        rowClassName={(x) => (x.overdue ? 'task-row--overdue' : '')}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered
            ? undefined
            : t(scope === 'team' ? 'tasks.empty.team' : 'tasks.empty.mine'),
        }}
      />
    </PageContainer>
  );
}
