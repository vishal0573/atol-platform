import {
  CheckCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  LoadingOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, App, Button, Drawer, Flex, Space, Switch, Tag, Typography } from 'antd';
import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { FormDrawer } from '@/features/masters/shared';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import { ScheduleForm } from './ScheduleForm';
import {
  useRunNow,
  useRuns,
  useSchedules,
  useToggleSchedule,
  type Cadence,
  type RunRow,
  type Schedule,
} from './api';

export function cadenceText(c: Cadence | null, t: TFunction): string {
  if (!c) return '\u2014';
  if (c.frequency === 'DAILY') return t('schedules.cadence.DAILY', { time: c.time });
  if (c.frequency === 'WEEKLY')
    return t('schedules.cadence.WEEKLY', {
      day: t(`schedules.weekday.${c.weekday ?? 1}`),
      time: c.time,
    });
  return t('schedules.cadence.MONTHLY', { day: c.dayOfMonth ?? 1, time: c.time });
}

const RUN_ICON = {
  DONE: <CheckCircleFilled style={{ color: statusColours.green.solid }} />,
  PARTIAL: <ExclamationCircleFilled style={{ color: statusColours.amber.solid }} />,
  FAILED: <CloseCircleFilled style={{ color: statusColours.red.solid }} />,
  RUNNING: <LoadingOutlined />,
} as const;

function RunsDrawer({ schedule, onClose }: { schedule: Schedule | null; onClose: () => void }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const q = useRuns(schedule?.id ?? null, page);
  const reasons = (r: RunRow) => {
    const by = new Map<string, number>();
    r.detail
      .filter((d) => d.status !== 'SENT')
      .forEach((d) => by.set(d.reason ?? d.status, (by.get(d.reason ?? d.status) ?? 0) + 1));
    return [...by]
      .map(([k, n]) => `${t(`schedules.reason.${k}`, { defaultValue: k })} (${n})`)
      .join(', ');
  };
  return (
    <Drawer
      open={!!schedule}
      onClose={onClose}
      width={640}
      title={t('schedules.runs_title', { name: schedule?.name ?? '' })}
      destroyOnHidden
    >
      <AdminTable<RunRow>
        query={q}
        rowKey={(r) => r.id}
        page={page}
        pageSize={10}
        onPageChange={(p) => setPage(p)}
        empty={{ title: t('schedules.runs_empty') }}
        columns={[
          {
            key: 'when',
            title: t('schedules.col.when'),
            card: 'title',
            render: (r) => formatDateTime(r.startedAt),
          },
          {
            key: 'status',
            title: t('schedules.col.status'),
            card: 'badge',
            render: (r) => (
              <span>
                {RUN_ICON[r.status]} {t(`schedules.run_status.${r.status}`)}
              </span>
            ),
          },
          {
            key: 'counts',
            title: t('schedules.col.result'),
            render: (r) =>
              t('schedules.run_counts', { sent: r.sent, skipped: r.skipped, failed: r.failed }),
          },
          {
            key: 'why',
            title: t('schedules.col.why'),
            render: (r) => reasons(r) || '\u2014',
            hideInCard: (r) => !reasons(r),
          },
        ]}
      />
    </Drawer>
  );
}

/** W-RPT-03 Scheduled reports: list, create and edit, pause, send now, and the run log (ATOL-608). */
export default function SchedulesPage() {
  const { t } = useTranslation();
  const q = useSchedules();
  const toggle = useToggleSchedule();
  const run = useRunNow();
  const { modal } = App.useApp();
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null);
  const [log, setLog] = useState<Schedule | null>(null);

  const doRun = (s: Schedule) =>
    modal.confirm({
      title: t('schedules.run_confirm_title', { name: s.name }),
      content: t('schedules.run_confirm_body'),
      okText: t('schedules.run_now'),
      cancelText: t('common.button.cancel'),
      onOk: async () => {
        try {
          const r = await run.mutateAsync(s.id);
          notify.success(
            t('schedules.run_done', { sent: r.sent, skipped: r.skipped, failed: r.failed }),
          );
        } catch (e) {
          notify.error(errorMessage(toAppError(e)));
        }
      },
    });

  const columns: AdminColumn<Schedule>[] = [
    { key: 'name', title: t('schedules.field.name'), card: 'title', render: (s) => s.name },
    {
      key: 'active',
      title: t('schedules.col.active'),
      card: 'badge',
      render: (s) => (
        <Switch
          checked={s.isActive}
          checkedChildren={t('schedules.on')}
          unCheckedChildren={t('schedules.off')}
          aria-label={t('schedules.toggle', { name: s.name })}
          loading={toggle.isPending && toggle.variables?.id === s.id}
          onClick={(_c, e) => e.stopPropagation()}
          onChange={async (on) => {
            try {
              await toggle.mutateAsync({ id: s.id, isActive: on });
              notify.success(t(on ? 'schedules.resumed' : 'schedules.paused'));
            } catch (e) {
              notify.error(errorMessage(toAppError(e)));
            }
          }}
        />
      ),
    },
    {
      key: 'report',
      title: t('schedules.field.report'),
      render: (s) => t(`schedules.kind.${s.report}`, { defaultValue: s.report }),
    },
    {
      key: 'cadence',
      title: t('schedules.field.cadence'),
      render: (s) => cadenceText(s.cadence, t),
    },
    {
      key: 'window',
      title: t('schedules.field.window'),
      priority: 2,
      render: (s) => t(`schedules.window.${s.window}`),
    },
    {
      key: 'roles',
      title: t('schedules.field.roles'),
      priority: 2,
      render: (s) => (
        <Flex gap={4} wrap>
          {s.roles.map((r) => (
            <Tag key={r} style={{ marginInlineEnd: 0 }}>
              {r}
            </Tag>
          ))}
        </Flex>
      ),
    },
    {
      key: 'last',
      title: t('schedules.col.last_run'),
      priority: 3,
      render: (s) => (s.lastRunAt ? formatDateTime(s.lastRunAt) : t('schedules.never')),
    },
    {
      key: 'actions',
      title: '',
      card: 'actions',
      render: (s) => (
        <Space wrap onClick={(e) => e.stopPropagation()}>
          <Button size="small" onClick={() => setEditing(s)}>
            {t('schedules.edit_button')}
          </Button>
          <Button size="small" disabled={!s.isActive} onClick={() => doRun(s)}>
            {t('schedules.run_now')}
          </Button>
          <Button size="small" onClick={() => setLog(s)}>
            {t('schedules.runs')}
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <PageContainer title={t('schedules.title')} content={t('schedules.intro')}>
      <Flex justify="space-between" align="center" style={{ marginBottom: 16 }} wrap gap={8}>
        <Typography.Text type="secondary">{t('schedules.timezone_note')}</Typography.Text>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing('new')}>
          {t('schedules.new')}
        </Button>
      </Flex>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('schedules.rights_note')}
      />
      <AdminTable<Schedule>
        query={q}
        columns={columns}
        rowKey={(s) => s.id}
        pageSize={100}
        empty={{ title: t('schedules.empty') }}
        ariaLabel={t('schedules.title')}
      />
      <FormDrawer
        open={editing !== null}
        title={editing === 'new' ? t('schedules.new') : t('schedules.edit')}
        onClose={() => setEditing(null)}
      >
        {(setDirty) => (
          <ScheduleForm
            item={editing && editing !== 'new' ? editing : undefined}
            setDirty={setDirty}
            onDone={() => setEditing(null)}
          />
        )}
      </FormDrawer>
      <RunsDrawer schedule={log} onClose={() => setLog(null)} />
    </PageContainer>
  );
}
