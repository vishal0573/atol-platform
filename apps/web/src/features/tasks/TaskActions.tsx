import {
  CheckCircleOutlined,
  CheckOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  SearchOutlined,
  UserSwitchOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Button, Empty, Input, List, Modal, Space, Spin, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, vmsg } from '@/components/Form';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { ReasonSelect } from '@/features/enquiries/pickers';
import { useBp } from '@/hooks/useBp';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/authStore';
import { canDo, taskKeys, useEmployeeSearch, type Task } from './api';

type Dialog = 'pause' | 'escalate' | 'complete' | 'reassign' | null;

const note = z
  .string()
  .trim()
  .max(500, vmsg('val.max_length', { n: 500 }))
  .optional();

/**
 * The buttons a task offers, driven by the server's `actions` (never by role in the UI).
 * Acknowledge, resume and reassign are one click; pause, complete and escalate ask for a reason.
 */
export function TaskActionBar({ task, compact = false }: { task: Task; compact?: boolean }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<Dialog>(null);
  const bp = useBp();
  const mayAck = usePermission('tasks.ack');
  const mayReassign = usePermission('tasks.reassign');

  const act = useIdempotentMutation<{ path: string; body?: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (await api.post(`/tasks/${task.id}/${path}`, body ?? {}, config)).data,
    invalidate: [taskKeys.all as unknown as string[]],
  });
  const busy = act.isPending;
  const close = () => setDialog(null);
  const size = compact ? 'small' : 'middle';
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  const quick = (path: string, okMsg: string) =>
    act.mutate({ path }, { onSuccess: () => notify.success(okMsg) });

  return (
    <Space
      wrap
      size={compact ? 4 : 8}
      onClick={stop}
      style={compact ? { maxWidth: bp === 'sm' ? 130 : 250 } : undefined}
      role="group"
      aria-label={t('tasks.actions.label')}
      data-testid="task-actions"
    >
      {mayAck && canDo(task.actions, 'acknowledge') && (
        <Button
          type="primary"
          size={size}
          icon={<CheckOutlined />}
          loading={busy}
          onClick={() => quick('acknowledge', t('tasks.msg.acknowledged'))}
        >
          {t('tasks.action.acknowledge')}
        </Button>
      )}
      {mayAck && canDo(task.actions, 'complete') && (
        <Button
          size={size}
          icon={<CheckCircleOutlined />}
          disabled={busy}
          onClick={() => setDialog('complete')}
        >
          {t('tasks.action.complete')}
        </Button>
      )}
      {mayAck && canDo(task.actions, 'pause') && (
        <Button
          size={size}
          icon={<PauseCircleOutlined />}
          disabled={busy}
          onClick={() => setDialog('pause')}
        >
          {t('tasks.action.pause')}
        </Button>
      )}
      {mayAck && canDo(task.actions, 'resume') && (
        <Button
          size={size}
          icon={<PlayCircleOutlined />}
          loading={busy}
          onClick={() => quick('resume', t('tasks.msg.resumed'))}
        >
          {t('tasks.action.resume')}
        </Button>
      )}
      {mayReassign && canDo(task.actions, 'reassign') && (
        <Button
          size={size}
          icon={<UserSwitchOutlined />}
          disabled={busy}
          onClick={() => setDialog('reassign')}
        >
          {t('tasks.action.reassign')}
        </Button>
      )}
      {mayAck && canDo(task.actions, 'escalate') && (
        <Button
          size={size}
          danger
          icon={<WarningOutlined />}
          disabled={busy}
          onClick={() => setDialog('escalate')}
        >
          {t('tasks.action.escalate')}
        </Button>
      )}

      <ActionDialog
        open={dialog === 'pause'}
        title={t('tasks.action.pause')}
        okText={t('tasks.action.pause')}
        schema={z.object({
          reasonCodeId: z
            .string({ required_error: 'val.select_required' })
            .min(1, 'val.select_required'),
          note,
        })}
        defaults={{ reasonCodeId: undefined, note: '' }}
        intro={
          <Typography.Paragraph type="secondary">{t('tasks.pause.help')}</Typography.Paragraph>
        }
        onClose={close}
        onSubmit={async (v) => {
          await act.mutateAsync({
            path: 'pause',
            body: { reasonCodeId: v.reasonCodeId, note: v.note || undefined },
          });
          notify.success(t('tasks.msg.paused'));
        }}
      >
        {() => (
          <>
            <FormField
              name="reasonCodeId"
              label={t('tasks.field.pause_reason')}
              render={(f, invalid, id) => (
                <ReasonSelect
                  type="PAUSE"
                  id={id}
                  value={f.value}
                  onChange={f.onChange}
                  invalid={invalid}
                />
              )}
            />
            <NoteField />
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'complete'}
        title={t('tasks.action.complete')}
        okText={t('tasks.action.complete')}
        schema={z.object({ note })}
        defaults={{ note: '' }}
        intro={<Typography.Paragraph>{t('tasks.complete.help')}</Typography.Paragraph>}
        onClose={close}
        onSubmit={async (v) => {
          await act.mutateAsync({ path: 'complete', body: { note: v.note || undefined } });
          notify.success(t('tasks.msg.completed'));
        }}
      >
        {() => <NoteField />}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'escalate'}
        title={t('tasks.action.escalate')}
        okText={t('tasks.action.escalate_send')}
        danger
        schema={z.object({
          reason: z
            .string()
            .trim()
            .min(3, vmsg('val.min_length', { n: 3 }))
            .max(500, vmsg('val.max_length', { n: 500 })),
        })}
        defaults={{ reason: '' }}
        intro={
          <Typography.Paragraph type="secondary">{t('tasks.escalate.help')}</Typography.Paragraph>
        }
        onClose={close}
        onSubmit={async (v) => {
          await act.mutateAsync({ path: 'escalate', body: { reason: v.reason } });
          notify.success(t('tasks.msg.escalated'));
        }}
      >
        {() => (
          <FormField
            name="reason"
            label={t('tasks.field.escalate_reason')}
            render={(f, invalid, id) => (
              <Input.TextArea
                id={id}
                rows={3}
                maxLength={500}
                status={invalid ? 'error' : undefined}
                value={f.value ?? ''}
                onChange={f.onChange}
                onBlur={f.onBlur}
              />
            )}
          />
        )}
      </ActionDialog>

      {dialog === 'reassign' && (
        <ReassignModal
          task={task}
          pending={busy}
          onClose={close}
          onPick={async (assigneeId, reason) => {
            await act.mutateAsync({ path: 'reassign', body: { assigneeId, reason } });
            notify.success(t('tasks.msg.reassigned'));
            close();
          }}
        />
      )}
    </Space>
  );
}

function NoteField() {
  const { t } = useTranslation();
  return (
    <FormField
      name="note"
      label={t('tasks.field.note')}
      render={(f, _i, id) => (
        <Input.TextArea
          id={id}
          rows={2}
          maxLength={500}
          value={f.value ?? ''}
          onChange={f.onChange}
        />
      )}
    />
  );
}

/**
 * Two-click reassign (US-M07-08): click "Reassign", click a colleague of the branch. The reason is
 * pre-filled and can be edited before the second click.
 */
function ReassignModal({
  task,
  pending,
  onClose,
  onPick,
}: {
  task: Task;
  pending: boolean;
  onClose: () => void;
  onPick: (assigneeId: string, reason: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const [search, setSearch] = useState('');
  const [reason, setReason] = useState(t('tasks.reassign.default_reason'));
  const [picked, setPicked] = useState<string | null>(null);
  const q = useDebouncedValue(search.trim(), 300);
  const people = useEmployeeSearch(q, task.branch.id);
  const rows = (people.data ?? []).filter((e) => e.id !== task.assignee.id);
  const reasonOk = reason.trim().length >= 3;
  const myId = useAuthStore((s) => s.me?.employeeId);
  const canTakeIt = !!myId && myId !== task.assignee.id;

  return (
    <Modal
      open
      title={t('tasks.reassign.title')}
      onCancel={() => !pending && onClose()}
      footer={null}
      maskClosable={false}
      width={bp === 'xs' ? '100%' : 520}
      style={bp === 'xs' ? { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 } : undefined}
    >
      <Typography.Paragraph type="secondary">
        {t('tasks.reassign.help', { name: task.assignee.name })}
      </Typography.Paragraph>
      {canTakeIt && (
        <Button
          block
          type="primary"
          ghost
          icon={<UserSwitchOutlined />}
          disabled={!reasonOk || pending}
          loading={picked === myId}
          onClick={() => {
            setPicked(myId);
            onPick(myId, reason.trim()).catch(() => setPicked(null));
          }}
          style={{ marginBottom: 8 }}
        >
          {t('tasks.reassign.to_me')}
        </Button>
      )}
      <Input
        allowClear
        prefix={<SearchOutlined />}
        placeholder={t('tasks.reassign.search')}
        aria-label={t('tasks.reassign.search')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ marginBottom: 8 }}
      />
      <div style={{ maxHeight: 280, overflowY: 'auto' }}>
        {people.isPending ? (
          <Spin />
        ) : people.isError ? (
          <Typography.Text type="danger">{t('tasks.reassign.load_failed')}</Typography.Text>
        ) : rows.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('state.empty.no_results')} />
        ) : (
          <List
            size="small"
            dataSource={rows}
            renderItem={(e) => (
              <List.Item
                actions={[
                  <Button
                    key="pick"
                    type="primary"
                    size="small"
                    disabled={!reasonOk || pending}
                    loading={picked === e.id}
                    onClick={() => {
                      setPicked(e.id);
                      onPick(e.id, reason.trim()).catch(() => setPicked(null));
                    }}
                  >
                    {t('tasks.reassign.pick')}
                  </Button>,
                ]}
              >
                {e.name}
              </List.Item>
            )}
          />
        )}
      </div>
      <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12 }}>
        {t('tasks.field.reassign_reason')}
      </Typography.Text>
      <Input.TextArea
        rows={2}
        maxLength={500}
        value={reason}
        status={reasonOk ? undefined : 'error'}
        onChange={(e) => setReason(e.target.value)}
        aria-label={t('tasks.field.reassign_reason')}
      />
      {!reasonOk && <Typography.Text type="danger">{t('val.reason_required')}</Typography.Text>}
    </Modal>
  );
}
