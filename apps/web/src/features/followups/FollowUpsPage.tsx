import { brand } from '@/theme';
import { CheckOutlined, EditOutlined, PlusOutlined, StopOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  App,
  Badge,
  Button,
  Calendar,
  Card,
  Flex,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Typography,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { useBp } from '@/hooks/useBp';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useOptionLabel } from '@/hooks/useOptions';
import { formatDate, formatTime } from '@/lib/dates';
import { FollowUpDrawer } from './FollowUpDrawer';
import {
  FOLLOWUP_STATUSES,
  fuKeys,
  useFollowUp,
  useFollowUps,
  type FollowUp,
  type FollowUpStatus,
} from './api';

const statusKey = (s: FollowUpStatus) => s.toLowerCase() as 'open';
const DAY = 'YYYY-MM-DD';

/** W-FUP-01 / T-FUP: follow-up calendar with reminders; mine or the team's in my scope, one day at a time. */
export default function FollowUpsPage() {
  const { t } = useTranslation();
  const kindLabel = useOptionLabel('FOLLOWUP_KIND');
  const { modal } = App.useApp();
  const navigate = useNavigate();
  const { id: deepId } = useParams();
  const bp = useBp();
  const [selected, setSelected] = useState<Dayjs>(dayjs());
  const [panel, setPanel] = useState<Dayjs>(dayjs());
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [status, setStatus] = useState<FollowUpStatus>();
  const [form, setForm] = useState<{ editing: FollowUp | null } | null>(null);
  const [doneFor, setDoneFor] = useState<FollowUp | null>(null);
  const [doneNote, setDoneNote] = useState('');

  const params = {
    from: panel.startOf('month').toISOString(),
    to: panel.endOf('month').toISOString(),
    mine: scope === 'mine' ? true : undefined,
    status,
    page: 1,
    pageSize: 100,
  };
  const list = useFollowUps(params);
  const deep = useFollowUp(deepId);

  // a notification deep link (/follow-ups/:id) jumps to that day
  useEffect(() => {
    if (deep.data) {
      const d = dayjs(deep.data.dueAt);
      setSelected(d);
      setPanel(d);
    }
  }, [deep.data]);

  const byDay = useMemo(() => {
    const m = new Map<string, FollowUp[]>();
    (list.data?.data ?? []).forEach((f) => {
      const k = dayjs(f.dueAt).format(DAY);
      m.set(k, [...(m.get(k) ?? []), f]);
    });
    return m;
  }, [list.data]);

  const dayItems = (byDay.get(selected.format(DAY)) ?? []).sort((a, b) =>
    a.dueAt.localeCompare(b.dueAt),
  );
  const overdue = (list.data?.data ?? []).filter(
    (f) => f.status === 'OPEN' && dayjs(f.dueAt).isBefore(dayjs()),
  ).length;
  const total = list.data?.meta.total ?? 0;

  const done = useIdempotentMutation<{ id: string; note?: string }, unknown>({
    mutationFn: async ({ id, note }, config) =>
      (await api.post(`/follow-ups/${id}/done`, note ? { note } : {}, config)).data,
    invalidate: [fuKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('followups.done_ok')),
  });
  const cancel = useIdempotentMutation<string, unknown>({
    mutationFn: async (id, config) => (await api.post(`/follow-ups/${id}/cancel`, {}, config)).data,
    invalidate: [fuKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('followups.cancel_ok')),
  });

  return (
    <PageContainer
      title={t('followups.title')}
      extra={[
        <Button
          key="add"
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setForm({ editing: null })}
        >
          {t('followups.add')}
        </Button>,
      ]}
    >
      <Flex gap={12} wrap style={{ marginBottom: 12 }} align="center">
        <Segmented
          value={scope}
          onChange={(v) => setScope(v as 'mine' | 'all')}
          options={[
            { value: 'mine', label: t('followups.scope.mine') },
            { value: 'all', label: t('followups.scope.all') },
          ]}
          aria-label={t('followups.title')}
        />
        <Select
          allowClear
          style={{ minWidth: 160 }}
          placeholder={t('followups.filter.status')}
          aria-label={t('followups.filter.status')}
          value={status}
          onChange={setStatus}
          options={FOLLOWUP_STATUSES.map((s) => ({
            value: s,
            label: t(`status.follow_up_promise.${statusKey(s)}`),
          }))}
        />
        {overdue > 0 && (
          <Typography.Text type="danger" strong>
            {t('followups.overdue_count', { count: overdue })}
          </Typography.Text>
        )}
      </Flex>
      {list.isError && !list.data ? (
        <Alert
          type="error"
          showIcon
          message={t('state.error.generic')}
          action={
            <Button size="small" onClick={() => void list.refetch()}>
              {t('state.error.retry')}
            </Button>
          }
          style={{ marginBottom: 12 }}
        />
      ) : null}
      {total > 100 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={t('followups.truncated', { n: 100, total })}
        />
      )}
      <Flex gap={16} vertical={bp === 'xs' || bp === 'sm'} align="stretch">
        <Card size="small" style={{ flex: '1 1 0', minWidth: 0 }} loading={list.isPending}>
          <Calendar
            fullscreen={bp !== 'xs'}
            value={selected}
            onSelect={(d) => {
              setSelected(d);
              if (!d.isSame(panel, 'month')) setPanel(d);
            }}
            onPanelChange={(d) => setPanel(d)}
            cellRender={(d, info) => {
              if (info.type !== 'date') return info.originNode;
              const items = byDay.get(d.format(DAY)) ?? [];
              if (items.length === 0) return null;
              const late = items.some(
                (f) => f.status === 'OPEN' && dayjs(f.dueAt).isBefore(dayjs()),
              );
              return (
                <Badge
                  count={items.length}
                  size="small"
                  color={late ? 'red' : 'blue'}
                  aria-label={t('followups.day_count', { count: items.length })}
                  style={{ marginInlineStart: 4 }}
                />
              );
            }}
          />
        </Card>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <Typography.Title level={5} style={{ marginTop: 0 }}>
            {formatDate(selected)}
          </Typography.Title>
          <QueryState
            query={{ ...list, data: list.data ? dayItems : undefined }}
            isEmpty={(d) => d.length === 0}
            empty={{
              title: t('followups.empty_day'),
              action: (
                <Button icon={<PlusOutlined />} onClick={() => setForm({ editing: null })}>
                  {t('followups.add')}
                </Button>
              ),
            }}
            skeleton={{ variant: 'list', rows: 3 }}
          >
            {(rows) => (
              <Flex vertical gap={8}>
                {rows.map((f) => {
                  const late = f.status === 'OPEN' && dayjs(f.dueAt).isBefore(dayjs());
                  return (
                    <Card
                      key={f.id}
                      size="small"
                      data-testid="followup"
                      className={late ? 'task-row--overdue' : undefined}
                      styles={
                        f.id === deepId
                          ? { body: { outline: `2px solid ${brand.blueAction}` } }
                          : undefined
                      }
                    >
                      <Flex justify="space-between" gap={8} wrap align="start">
                        <Typography.Text strong>
                          {formatTime(f.dueAt)} · {kindLabel(f.kind)}
                        </Typography.Text>
                        <Space size={4} wrap>
                          {late && (
                            <Typography.Text type="danger">{t('followups.late')}</Typography.Text>
                          )}
                          <StatusChip entity="follow_up_promise" status={statusKey(f.status)} />
                        </Space>
                      </Flex>
                      {f.client && <div>{f.client.name}</div>}
                      {f.enquiry && (
                        <Link to={`/enquiries/${f.enquiry.id}`}>{f.enquiry.number}</Link>
                      )}
                      {f.note && (
                        <Typography.Paragraph style={{ margin: '4px 0', overflowWrap: 'anywhere' }}>
                          {f.note}
                        </Typography.Paragraph>
                      )}
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {f.owner.name}
                        {f.source !== 'MANUAL'
                          ? ` · ${t(`followups.source.${f.source}`, { defaultValue: f.source })}`
                          : ''}
                      </Typography.Text>
                      {f.status === 'OPEN' && (
                        <Flex gap={8} wrap style={{ marginTop: 8 }}>
                          <Button
                            size="small"
                            type="primary"
                            icon={<CheckOutlined />}
                            onClick={() => {
                              setDoneNote('');
                              setDoneFor(f);
                            }}
                          >
                            {t('followups.done')}
                          </Button>
                          <Button
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => setForm({ editing: f })}
                          >
                            {t('followups.reschedule')}
                          </Button>
                          <Button
                            size="small"
                            danger
                            icon={<StopOutlined />}
                            onClick={() =>
                              modal.confirm({
                                title: t('followups.cancel_title'),
                                content: t('followups.cancel_body'),
                                okText: t('followups.cancel'),
                                cancelText: t('followups.keep'),
                                okButtonProps: { danger: true },
                                onOk: () => cancel.mutateAsync(f.id),
                              })
                            }
                          >
                            {t('followups.cancel')}
                          </Button>
                        </Flex>
                      )}
                    </Card>
                  );
                })}
              </Flex>
            )}
          </QueryState>
          {deepId && deep.isError && (
            <Alert
              type="warning"
              showIcon
              style={{ marginTop: 12 }}
              message={t('followups.not_found')}
              action={
                <Button size="small" onClick={() => navigate('/follow-ups')}>
                  {t('followups.clear')}
                </Button>
              }
            />
          )}
        </div>
      </Flex>
      {form && (
        <FollowUpDrawer
          open
          editing={form.editing}
          defaultDate={selected.format(DAY)}
          onClose={() => setForm(null)}
        />
      )}
      <Modal
        open={!!doneFor}
        title={t('followups.done_title')}
        okText={t('followups.done')}
        cancelText={t('common.button.cancel')}
        confirmLoading={done.isPending}
        onCancel={() => setDoneFor(null)}
        onOk={async () => {
          if (!doneFor) return;
          await done.mutateAsync({ id: doneFor.id, note: doneNote.trim() || undefined });
          setDoneFor(null);
        }}
      >
        <Input.TextArea
          rows={3}
          maxLength={500}
          value={doneNote}
          onChange={(e) => setDoneNote(e.target.value)}
          placeholder={t('followups.done_note')}
          aria-label={t('followups.done_note')}
        />
      </Modal>
    </PageContainer>
  );
}
