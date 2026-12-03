import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  FileSearchOutlined,
  LinkOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  RedoOutlined,
  RobotOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Collapse, Flex, Input, Select, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { aiUnavailableKey } from '@/features/ai/api';
import { AiSuggestion } from '@/features/ai/AiSuggestion';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { useEmployeeSearch } from '@/features/tasks/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { useAuthStore } from '@/stores/authStore';
import {
  EMAIL_CATEGORIES,
  emailKeys,
  useThreadDetail,
  type EmailCategory,
  type ThreadDetail,
} from './api';
import { CategoryTag, senderLabel, SlaBadge, ThreadChips } from './bits';
import { Composer } from './Composer';
import { MessageView } from './MessageView';

function EmployeeSelect({
  value,
  onChange,
  id,
}: {
  value?: string;
  onChange: (v: string) => void;
  id: string;
}) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.me);
  const [q, setQ] = useState('');
  const dq = useDebouncedValue(q.trim(), 300);
  const found = useEmployeeSearch(dq);
  const options = [
    ...(me?.employeeId ? [{ value: me.employeeId, label: t('email.assign.me') }] : []),
    ...(found.data ?? [])
      .filter((e) => e.id !== me?.employeeId)
      .map((e) => ({ value: e.id, label: e.name })),
  ];
  return (
    <Select
      id={id}
      showSearch
      filterOption={false}
      value={value || undefined}
      onChange={onChange}
      onSearch={setQ}
      loading={found.isFetching}
      options={options}
      placeholder={t('email.assign.choose')}
      notFoundContent={t('email.assign.none')}
      style={{ width: '100%' }}
    />
  );
}

const assignSchema = z.object({
  employeeId: z.string().min(1, 'val.required'),
  reason: z.string().trim().max(300).optional(),
});
const pauseSchema = z.object({
  reason: z.string().trim().min(3, 'val.required').max(200),
});

function Header({ th }: { th: ThreadDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canInbox = usePermission('email.inbox');
  const canAi = usePermission('ai.use');
  const canEnquiry = usePermission('enquiries.create');
  const [dialog, setDialog] = useState<'assign' | 'pause' | null>(null);
  const [extract, setExtract] = useState<{
    requestId: string;
    prefill: Record<string, unknown>;
  } | null>(null);
  const [extractBusy, setExtractBusy] = useState(false);
  const [extractHint, setExtractHint] = useState<string | null>(null);

  const act = useIdempotentMutation<{ path: string; body?: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (await api.post(`/email/threads/${th.id}/${path}`, body ?? {}, config)).data,
    invalidate: [emailKeys.all as unknown as string[]],
  });

  const runExtract = async () => {
    setExtractBusy(true);
    setExtractHint(null);
    try {
      const r = await api.post<{ requestId: string; prefill: Record<string, unknown> }>(
        `/email/threads/${th.id}/extract`,
      );
      setExtract(r.data);
    } catch (e) {
      const key = aiUnavailableKey(e);
      if (key) setExtractHint(t(key));
      else notify.error(t('email.extract.failed'));
    } finally {
      setExtractBusy(false);
    }
  };

  const closed = th.status === 'CLOSED';
  return (
    <Card size="small" styles={{ body: { padding: 12 } }}>
      <Flex gap={8} align="start">
        <Button
          className="eml-back"
          type="text"
          icon={<ArrowLeftOutlined />}
          aria-label={t('email.thread.back')}
          onClick={() => navigate('/email')}
        />
        <div style={{ minWidth: 0, flex: 1 }}>
          <Typography.Title level={5} style={{ margin: 0, overflowWrap: 'anywhere' }}>
            {th.subject}
          </Typography.Title>
          <Space wrap size={6} style={{ margin: '6px 0' }}>
            <ThreadChips thread={th} />
            <SlaBadge thread={th} />
            <CategoryTag category={th.aiCategory} byUser={th.categoryByUser} />
            {th.labels.map((l) => (
              <Tag key={l}>{l}</Tag>
            ))}
          </Space>
          <Typography.Text type="secondary" style={{ display: 'block', overflowWrap: 'anywhere' }}>
            {senderLabel(th)}
            {th.senderName && th.senderAddr ? ` <${th.senderAddr}>` : ''} · {th.account.address}
          </Typography.Text>
          <Typography.Text type="secondary">
            {t('email.thread.owner')}: {th.assignedTo?.name ?? t('email.unassigned')}
          </Typography.Text>
          <Space wrap size={4} style={{ display: 'flex', marginTop: 4 }}>
            {th.client && <Tag icon={<LinkOutlined />}>{th.client.name}</Tag>}
            {th.vendor && <Tag icon={<LinkOutlined />}>{th.vendor.firm}</Tag>}
            {th.enquiry && (
              <Tag icon={<LinkOutlined />}>
                <Link to={`/enquiries/${th.enquiry.id}`}>{th.enquiry.number}</Link>
              </Tag>
            )}
          </Space>
        </div>
      </Flex>

      {th.viewers.length > 0 && (
        <Alert
          style={{ marginTop: 8 }}
          type="info"
          showIcon
          message={t('email.thread.viewers', { names: th.viewers.map((v) => v.name).join(', ') })}
        />
      )}
      {th.paused && (
        <Alert
          style={{ marginTop: 8 }}
          type="warning"
          showIcon
          icon={<PauseCircleOutlined />}
          message={t('email.thread.paused', { reason: th.pauseReason ?? '' })}
        />
      )}

      {canInbox && (
        <Space wrap size={6} style={{ marginTop: 8 }}>
          <Button
            size="small"
            icon={<UserSwitchOutlined />}
            disabled={closed}
            onClick={() => setDialog('assign')}
          >
            {t('email.action.assign')}
          </Button>
          {closed ? (
            <Button
              size="small"
              icon={<RedoOutlined />}
              loading={act.isPending}
              onClick={() =>
                act.mutate(
                  { path: 'status', body: { status: 'IN_PROGRESS' } },
                  { onSuccess: () => notify.success(t('email.msg_reopened')) },
                )
              }
            >
              {t('email.action.reopen')}
            </Button>
          ) : (
            <Button
              size="small"
              icon={<CheckCircleOutlined />}
              loading={act.isPending}
              onClick={() =>
                act.mutate(
                  { path: 'status', body: { status: 'CLOSED' } },
                  { onSuccess: () => notify.success(t('email.msg_closed')) },
                )
              }
            >
              {t('email.action.close')}
            </Button>
          )}
          {!closed &&
            th.status !== 'REPLIED' &&
            (th.paused ? (
              <Button
                size="small"
                icon={<PlayCircleOutlined />}
                loading={act.isPending}
                onClick={() => act.mutate({ path: 'resume' })}
              >
                {t('email.action.resume')}
              </Button>
            ) : (
              <Button
                size="small"
                icon={<PauseCircleOutlined />}
                onClick={() => setDialog('pause')}
              >
                {t('email.action.pause')}
              </Button>
            ))}
          <Select
            size="small"
            value={th.aiCategory ?? undefined}
            placeholder={t('email.action.category')}
            aria-label={t('email.action.category')}
            style={{ minWidth: 150 }}
            onChange={(category: EmailCategory) =>
              act.mutate({ path: 'category', body: { category } })
            }
            options={EMAIL_CATEGORIES.map((c) => ({
              value: c,
              label: t(`email.category.${c.toLowerCase()}`),
            }))}
          />
          {canAi && canEnquiry && (
            <Button
              size="small"
              icon={<FileSearchOutlined />}
              loading={extractBusy}
              onClick={() => void runExtract()}
            >
              {t('email.action.extract')}
            </Button>
          )}
        </Space>
      )}
      {extractHint && (
        <Alert
          style={{ marginTop: 8 }}
          type="warning"
          showIcon
          message={extractHint}
          closable
          onClose={() => setExtractHint(null)}
        />
      )}
      {extract && (
        <div style={{ marginTop: 8 }}>
          <AiSuggestion title={t('email.extract.title')} requestId={extract.requestId}>
            <dl style={{ margin: 0 }} data-testid="extract-fields">
              {Object.entries(extract.prefill).map(([k, v]) => (
                <Flex key={k} gap={8}>
                  <dt style={{ minWidth: 120, color: 'var(--atol-ink)' }}>{k}</dt>
                  <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>
                    {v == null || v === '' ? (
                      <Tag>{t('email.extract.missing')}</Tag>
                    ) : typeof v === 'object' ? (
                      JSON.stringify(v)
                    ) : (
                      String(v)
                    )}
                  </dd>
                </Flex>
              ))}
            </dl>
            <Button
              style={{ marginTop: 8 }}
              type="primary"
              size="small"
              onClick={() =>
                navigate('/enquiries/new', {
                  state: { prefill: extract.prefill, emailThreadId: th.id, client: th.client },
                })
              }
            >
              {t('email.extract.open_form')}
            </Button>
          </AiSuggestion>
        </div>
      )}

      <ActionDialog
        open={dialog === 'assign'}
        title={t('email.action.assign')}
        okText={t('email.action.assign')}
        schema={assignSchema}
        defaults={{ employeeId: th.assignedToId ?? '', reason: '' }}
        onClose={() => setDialog(null)}
        onSubmit={async (v) => {
          await act.mutateAsync({
            path: 'assign',
            body: { employeeId: v.employeeId, ...(v.reason ? { reason: v.reason } : {}) },
          });
          notify.success(t('email.msg_assigned'));
        }}
      >
        {() => (
          <>
            <FormField
              name="employeeId"
              label={t('email.assign.owner')}
              render={(f, _i, fid) => (
                <EmployeeSelect id={fid} value={f.value as string} onChange={f.onChange} />
              )}
            />
            <FormField
              name="reason"
              label={t('email.assign.reason')}
              render={(f, _i, fid) => (
                <Input id={fid} maxLength={300} value={f.value ?? ''} onChange={f.onChange} />
              )}
            />
          </>
        )}
      </ActionDialog>
      <ActionDialog
        open={dialog === 'pause'}
        title={t('email.action.pause')}
        okText={t('email.action.pause')}
        schema={pauseSchema}
        defaults={{ reason: '' }}
        intro={t('email.pause.intro')}
        onClose={() => setDialog(null)}
        onSubmit={async (v) => {
          await act.mutateAsync({ path: 'pause', body: { reason: v.reason } });
          notify.success(t('email.msg_paused'));
        }}
      >
        {() => (
          <FormField
            name="reason"
            label={t('email.pause.reason')}
            render={(f, _i, fid) => (
              <Input id={fid} maxLength={200} value={f.value ?? ''} onChange={f.onChange} />
            )}
          />
        )}
      </ActionDialog>
    </Card>
  );
}

function Summary({ th }: { th: ThreadDetail }) {
  const { t } = useTranslation();
  const canAi = usePermission('ai.use');
  const [result, setResult] = useState<{ summary: string; requestId: string } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setHint(null);
    try {
      setResult(
        (
          await api.post<{ summary: string; requestId: string }>(
            `/email/threads/${th.id}/summarise`,
          )
        ).data,
      );
    } catch (e) {
      const key = aiUnavailableKey(e);
      if (key) setHint(t(key));
      else notify.error(t('err.unknown'));
    } finally {
      setBusy(false);
    }
  };
  const text = result?.summary ?? th.summary;
  return (
    <>
      {text && (
        <AiSuggestion title={t('email.summary.title')} requestId={result?.requestId}>
          <Typography.Text data-testid="thread-summary">{text}</Typography.Text>
        </AiSuggestion>
      )}
      {canAi && (
        <Button size="small" icon={<RobotOutlined />} loading={busy} onClick={() => void run()}>
          {text ? t('email.summary.refresh') : t('email.summary.action')}
        </Button>
      )}
      {hint && (
        <Alert type="warning" showIcon message={hint} closable onClose={() => setHint(null)} />
      )}
    </>
  );
}

function Notes({ th }: { th: ThreadDetail }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const add = useIdempotentMutation<{ body: string }, unknown>({
    mutationFn: async (v, config) =>
      (await api.post(`/email/threads/${th.id}/notes`, v, config)).data,
    invalidate: [emailKeys.thread(th.id) as unknown as string[]],
  });
  return (
    <Card size="small" title={t('email.notes.title')}>
      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        {t('email.notes.internal')}
      </Typography.Paragraph>
      {th.notes.length === 0 && (
        <Typography.Text type="secondary">{t('email.notes.none')}</Typography.Text>
      )}
      {th.notes.map((n) => (
        <div key={n.id} style={{ marginBottom: 8 }}>
          <Typography.Text strong>{n.author?.name ?? ''}</Typography.Text>{' '}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {formatDateTime(n.createdAt)}
          </Typography.Text>
          <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.body}</div>
        </div>
      ))}
      <Flex gap={8} align="end">
        <Input.TextArea
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoSize={{ minRows: 1, maxRows: 5 }}
          maxLength={4000}
          aria-label={t('email.notes.placeholder')}
          placeholder={t('email.notes.placeholder')}
        />
        <Button
          loading={add.isPending}
          disabled={!text.trim()}
          onClick={() => add.mutate({ body: text.trim() }, { onSuccess: () => setText('') })}
        >
          {t('email.notes.add')}
        </Button>
      </Flex>
    </Card>
  );
}

/** Thread pane (W-EML-02): header and actions, AI summary, messages, notes, history and the reply composer. */
export function ThreadView({ id }: { id: string }) {
  const { t } = useTranslation();
  const q = useThreadDetail(id);
  const canReply = usePermission('email.reply');
  return (
    <QueryState query={q} skeleton={{ variant: 'detail' }}>
      {(th) => {
        const messages = th.emailMessages.filter((m) => !m.isDraft);
        return (
          <Space
            direction="vertical"
            size={12}
            style={{ width: '100%' }}
            data-testid="email-thread"
          >
            <Header th={th} />
            <Summary th={th} />
            <div role="log" aria-label={t('email.thread.messages')}>
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {messages.map((m) => (
                  <MessageView key={m.id} m={m} />
                ))}
              </Space>
            </div>
            {canReply ? (
              <Composer key={th.id} thread={th} />
            ) : (
              <Typography.Text type="secondary">
                {t('email.composer.no_permission')}
              </Typography.Text>
            )}
            <Notes th={th} />
            <Collapse
              size="small"
              items={[
                {
                  key: 'h',
                  label: t('email.history.title'),
                  children: th.events.length ? (
                    <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                      {th.events.map((e) => (
                        <li key={e.id}>
                          {t(`email.event.${e.type.toLowerCase()}`, { defaultValue: e.type })} ·{' '}
                          {formatDateTime(e.createdAt)}
                          {e.actor?.name
                            ? ` · ${t('email.history.by', { name: e.actor.name })}`
                            : ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    t('email.history.none')
                  ),
                },
              ]}
            />
          </Space>
        );
      }}
    </QueryState>
  );
}
