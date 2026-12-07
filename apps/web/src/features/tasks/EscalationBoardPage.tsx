import {
  AlertOutlined,
  ClockCircleOutlined,
  FireOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Card, Col, Row, Segmented, Select, Space, Statistic, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { EscalationBadge } from '@/components/EscalationBadge';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { POLL_MS } from '@/features/enquiries/api';
import { useListParams } from '@/hooks/useListParams';
import { formatDateTime } from '@/lib/dates';
import { statusColours, type EscalationLevel, type StatusColour } from '@/theme';
import {
  useEscalationBoard,
  useFiredEscalations,
  type BoardRow,
  type FiredEscalation,
} from './api';
import { statusKey, useTaskLive } from './TasksPage';

const levelOf = (n: number) => Math.min(4, Math.max(0, n)) as EscalationLevel;

function Tile({
  label,
  value,
  icon,
  colour,
}: {
  label: string;
  value: number;
  icon: ReactNode;
  /** Only applied when value > 0; a zero count stays neutral. */
  colour: StatusColour;
}) {
  const c = statusColours[value > 0 ? colour : 'grey'];
  return (
    <Card size="small" style={{ borderColor: c.solid }} data-testid="board-tile">
      <Statistic
        title={
          <Space size={6}>
            <span style={{ color: c.solid }}>{icon}</span>
            {label}
          </Space>
        }
        value={value}
        valueStyle={{ color: c.text, fontWeight: 700 }}
      />
    </Card>
  );
}

/** W-ESC-02 / M-ESC-01: counts per branch or zone (red from level 2) and the escalations that fired. */
export default function EscalationBoardPage() {
  const { t } = useTranslation();
  const [groupBy, setGroupBy] = useState<'branch' | 'zone'>('branch');
  const { connected } = useTaskLive();
  const board = useEscalationBoard(groupBy, connected ? false : POLL_MS);
  const lp = useListParams();
  const fired = useFiredEscalations({ ...lp.params, level: lp.filters.level });

  const boardColumns: AdminColumn<BoardRow>[] = [
    {
      key: 'name',
      title: t(groupBy === 'zone' ? 'tasks.board.zone' : 'tasks.board.branch'),
      card: 'title',
      render: (r) => r.name,
    },
    {
      key: 'level',
      title: t('tasks.board.max_level'),
      card: 'badge',
      render: (r) => (
        <Space size={4}>
          {r.red && (
            <Typography.Text type="danger" strong>
              <WarningOutlined /> {t('tasks.board.red')}
            </Typography.Text>
          )}
          <EscalationBadge level={levelOf(r.maxLevel)} compact />
        </Space>
      ),
    },
    { key: 'open', title: t('tasks.board.open'), align: 'right', render: (r) => r.open },
    {
      key: 'overdue',
      title: t('tasks.board.overdue'),
      align: 'right',
      render: (r) =>
        r.overdue > 0 ? (
          <Typography.Text type="danger" strong>
            {r.overdue}
          </Typography.Text>
        ) : (
          r.overdue
        ),
    },
    { key: 'esc', title: t('tasks.board.escalated'), align: 'right', render: (r) => r.escalated },
    { key: 'crit', title: t('tasks.board.critical'), align: 'right', render: (r) => r.critical },
    {
      key: 'reassign',
      title: t('tasks.board.needs_reassignment'),
      align: 'right',
      render: (r) =>
        r.needsReassignment > 0 ? (
          <Link to="/tasks?flagged=true&scope=team">
            <StatusChip entity="task_flag" status="needs_reassignment" /> {r.needsReassignment}
          </Link>
        ) : (
          r.needsReassignment
        ),
    },
  ];

  const firedColumns: AdminColumn<FiredEscalation>[] = [
    {
      key: 'level',
      title: t('tasks.field.level'),
      card: 'title',
      render: (e) => <EscalationBadge level={levelOf(e.level)} />,
    },
    {
      key: 'task',
      title: t('tasks.field.task'),
      render: (e) => <Link to={`/tasks/${e.task.id}`}>{t(`tasks.type.${e.task.type}`)}</Link>,
    },
    {
      key: 'status',
      title: t('tasks.field.status'),
      card: 'badge',
      render: (e) => <StatusChip entity="task" status={statusKey(e.task.status)} />,
    },
    {
      key: 'to',
      title: t('tasks.board.target'),
      render: (e) => (
        <Space direction="vertical" size={0}>
          <span>{e.targetEmployee.name}</span>
          <Typography.Text type="secondary">{e.task.branch.name}</Typography.Text>
        </Space>
      ),
    },
    {
      key: 'reason',
      title: t('tasks.board.reason'),
      priority: 2,
      render: (e) => t(`tasks.reason.${e.reason}`, { defaultValue: e.reason }),
    },
    {
      key: 'at',
      title: t('tasks.board.fired_at'),
      priority: 2,
      render: (e) => formatDateTime(e.firedAt),
    },
    {
      key: 'ack',
      title: t('tasks.board.acknowledged'),
      priority: 2,
      render: (e) =>
        e.acknowledgedAt ? formatDateTime(e.acknowledgedAt) : t('tasks.board.not_acked'),
    },
  ];

  return (
    <PageContainer title={t('tasks.board.title')}>
      <Segmented
        style={{ marginBottom: 16 }}
        value={groupBy}
        onChange={(v) => setGroupBy(v as 'branch' | 'zone')}
        options={[
          { value: 'branch', label: t('tasks.board.by_branch') },
          { value: 'zone', label: t('tasks.board.by_zone') },
        ]}
        aria-label={t('tasks.board.group_label')}
      />
      <QueryState
        query={board}
        isEmpty={(d) => d.data.length === 0}
        empty={{ title: t('tasks.board.empty') }}
        skeleton={{ variant: 'dashboard' }}
      >
        {(d) => {
          const sum = (k: 'open' | 'overdue' | 'escalated' | 'critical') =>
            d.data.reduce((a, r) => a + r[k], 0);
          return (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} lg={6}>
                  <Tile
                    label={t('tasks.board.open')}
                    value={sum('open')}
                    icon={<ClockCircleOutlined />}
                    colour="blue"
                  />
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Tile
                    label={t('tasks.board.overdue')}
                    value={sum('overdue')}
                    icon={<WarningOutlined />}
                    colour="red"
                  />
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Tile
                    label={t('tasks.board.escalated')}
                    value={sum('escalated')}
                    icon={<AlertOutlined />}
                    colour="orange"
                  />
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Tile
                    label={t('tasks.board.critical')}
                    value={sum('critical')}
                    icon={<FireOutlined />}
                    colour="darkred"
                  />
                </Col>
              </Row>
              <AdminTable
                ariaLabel={t('tasks.board.title')}
                query={{ ...board, data: { data: d.data } }}
                columns={boardColumns}
                rowKey={(r) => r.id}
                rowClassName={(r) => (r.red ? 'task-row--overdue' : '')}
              />
            </Space>
          );
        }}
      </QueryState>

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        {t('tasks.board.fired_title')}
      </Typography.Title>
      <ListToolbar>
        <Select
          allowClear
          value={lp.filters.level}
          onChange={(v) => lp.setFilter('level', v)}
          options={[0, 1, 2, 3, 4].map((n) => ({
            value: String(n),
            label: t(`status.escalation_level.l${n}`),
          }))}
          placeholder={t('tasks.field.level')}
          aria-label={t('tasks.field.level')}
          style={{ width: 240 }}
        />
      </ListToolbar>
      <AdminTable
        ariaLabel={t('tasks.board.fired_title')}
        query={fired}
        columns={firedColumns}
        rowKey={(e) => e.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('tasks.board.fired_empty'),
        }}
      />
    </PageContainer>
  );
}
