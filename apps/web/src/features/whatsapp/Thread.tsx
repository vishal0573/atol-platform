import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  LinkOutlined,
  RedoOutlined,
  SendOutlined,
  UserSwitchOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Flex, Input, Select, Space, Tag, Typography } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { TranslateButton } from '@/features/ai/TranslateButton';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime, formatTime } from '@/lib/dates';
import { formatMobile } from '@/lib/phone';
import { neutral, statusColours } from '@/theme';
import { z } from 'zod';
import { FormField } from '@/components/Form';
import {
  useConversation,
  useQuickReplies,
  useThread,
  waKeys,
  type Conversation,
  type WaMessage,
} from './api';
import { ExtractRateButton } from '@/features/ratedrafts/ExtractRateButton';
import { AssignModal, LinkModal } from './LinkModal';
import { TemplatePicker } from './TemplatePicker';

const statusKey = (s: string) => s.toLowerCase() as 'new';

export const contactName = (c: Pick<Conversation, 'vendor' | 'vendorContact' | 'contactPhone'>) =>
  c.vendor?.firm ?? c.vendorContact?.name ?? formatMobile(c.contactPhone);

function Bubble({ m }: { m: WaMessage }) {
  const { t } = useTranslation();
  const out = m.direction === 'OUT';
  const c = out ? statusColours.blue : null;
  return (
    <div
      style={{ alignSelf: out ? 'flex-end' : 'flex-start', maxWidth: '85%' }}
      data-testid="wa-message"
      data-direction={m.direction}
    >
      <div
        style={{
          background: c ? c.tint : neutral.grey100,
          border: `1px solid ${c ? c.solid : neutral.grey300}`,
          borderRadius: 12,
          padding: '8px 12px',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        }}
      >
        {m.body ?? (
          <i>
            {t('wa.thread.media', { type: t(`wa.msgtype.${m.type}`, { defaultValue: m.type }) })}
          </i>
        )}
      </div>
      {!out && m.body && <TranslateButton text={m.body} />}
      {!out && m.body && m.type === 'TEXT' && <ExtractRateButton messageId={m.id} />}
      <Flex
        gap={6}
        wrap
        align="center"
        justify={out ? 'flex-end' : 'flex-start'}
        style={{ marginTop: 2 }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {m.sentBy ? `${m.sentBy.name} · ` : ''}
          {formatTime(m.timestamp)}
        </Typography.Text>
        {out && <StatusChip entity="message_delivery" status={statusKey(m.status) as 'queued'} />}
        {out && m.status === 'FAILED' && m.errorCode && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {m.errorCode}
          </Typography.Text>
        )}
      </Flex>
    </div>
  );
}

/** Thread pane: header (contact, owner, links, resolve), messages, reply box with quick replies and template fallback. */
export function Thread({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canReply = usePermission('wa.reply');
  const conv = useConversation(id);
  const thread = useThread(id);
  const [modal, setModal] = useState<'assign' | 'link' | 'resolve' | 'template' | null>(null);
  const [templateHint, setTemplateHint] = useState<string>();
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const language = conv.data?.vendor?.language ?? 'EN';
  const quick = useQuickReplies(language);

  const messages = useMemo(
    () => [...(thread.data?.pages.flatMap((p) => p.data) ?? [])].reverse(),
    [thread.data],
  );

  // mark read once the thread is open
  const unread = conv.data?.unreadCount ?? 0;
  useEffect(() => {
    if (!unread) return;
    void api.post(`/wa/conversations/${id}/read`).then(
      () => void qc.invalidateQueries({ queryKey: waKeys.all }),
      () => undefined,
    );
  }, [id, unread, qc]);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length, id]);

  const act = useIdempotentMutation<{ path: string; body?: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (await api.post(`/wa/conversations/${id}/${path}`, body ?? {}, config)).data,
    invalidate: [waKeys.all as unknown as string[]],
  });
  const reply = useIdempotentMutation<
    { text?: string; templateCode?: string; vars?: Record<string, string> },
    unknown
  >({
    mutationFn: async (body, config) =>
      (await api.post(`/wa/conversations/${id}/messages`, body, config)).data,
    invalidate: [waKeys.all as unknown as string[]],
  });

  const sendText = () => {
    const body = text.trim();
    if (!body || reply.isPending) return;
    reply.mutate(
      { text: body },
      {
        onSuccess: () => setText(''),
        onError: (e) => {
          const err = toAppError(e);
          if (err.code === 'WA_WINDOW_CLOSED' && err.params['templateRequired']) {
            setTemplateHint(t('wa.picker.window_closed'));
            setModal('template');
            void qc.invalidateQueries({ queryKey: waKeys.conversation(id) });
          }
        },
      },
    );
  };

  return (
    <QueryState query={conv} skeleton={{ variant: 'detail' }}>
      {(c) => (
        <Card size="small" styles={{ body: { padding: 12 } }} data-testid="wa-thread">
          <Flex justify="space-between" gap={8} wrap align="start">
            <Space direction="vertical" size={2} style={{ minWidth: 0 }}>
              <Space wrap>
                <Button
                  className="wa-back"
                  type="text"
                  icon={<ArrowLeftOutlined />}
                  aria-label={t('wa.thread.back')}
                  onClick={() => navigate('/whatsapp')}
                />
                <Typography.Text strong style={{ fontSize: 16 }}>
                  {contactName(c)}
                </Typography.Text>
                <StatusChip entity="whatsapp_conversation" status={statusKey(c.status) as 'new'} />
                {c.unknownContact && <Tag color="warning">{t('wa.unknown')}</Tag>}
              </Space>
              <Typography.Text type="secondary">
                {formatMobile(c.contactPhone)}
                {c.branch ? ` · ${c.branch.name}` : ''}
                {` · ${t('wa.thread.owner')}: ${c.assignedTo?.name ?? t('wa.unassigned')}`}
              </Typography.Text>
              <Space wrap size={4}>
                {c.linkedEnquiry && (
                  <Tag icon={<LinkOutlined />}>
                    <Link to={`/enquiries/${c.linkedEnquiry.id}`}>{c.linkedEnquiry.number}</Link>
                  </Tag>
                )}
                {c.linkedPlacement && (
                  <Tag icon={<LinkOutlined />}>
                    <Link to={`/placements/${c.linkedPlacement.id}`}>
                      {c.linkedPlacement.number}
                    </Link>
                  </Tag>
                )}
              </Space>
            </Space>
            {canReply && (
              <Space wrap size={4}>
                <Button
                  size="small"
                  icon={<UserSwitchOutlined />}
                  onClick={() => setModal('assign')}
                >
                  {t('wa.action.assign')}
                </Button>
                <Button size="small" icon={<LinkOutlined />} onClick={() => setModal('link')}>
                  {t('wa.action.link')}
                </Button>
                {c.status === 'RESOLVED' ? (
                  <Button
                    size="small"
                    icon={<RedoOutlined />}
                    loading={act.isPending}
                    onClick={() =>
                      act.mutate(
                        { path: 'reopen' },
                        { onSuccess: () => notify.success(t('wa.msg.reopened')) },
                      )
                    }
                  >
                    {t('wa.action.reopen')}
                  </Button>
                ) : (
                  <Button
                    size="small"
                    icon={<CheckCircleOutlined />}
                    onClick={() => setModal('resolve')}
                  >
                    {t('wa.action.resolve')}
                  </Button>
                )}
              </Space>
            )}
          </Flex>

          {c.replyOverdue && (
            <Alert
              style={{ marginTop: 8 }}
              type="error"
              showIcon
              icon={<WarningOutlined />}
              message={t('wa.thread.reply_overdue')}
            />
          )}

          <div
            className="wa-thread-scroll"
            role="log"
            aria-label={t('wa.thread.messages')}
            style={{ marginTop: 8 }}
          >
            {thread.hasNextPage && (
              <Button
                size="small"
                onClick={() => void thread.fetchNextPage()}
                loading={thread.isFetchingNextPage}
              >
                {t('wa.thread.older')}
              </Button>
            )}
            <QueryState
              query={thread}
              isEmpty={() => messages.length === 0}
              empty={{ title: t('wa.thread.empty') }}
              skeleton={{ variant: 'list', rows: 3 }}
            >
              {() => messages.map((m) => <Bubble key={m.id} m={m} />)}
            </QueryState>
            <div ref={endRef} />
          </div>

          {canReply ? (
            <div style={{ marginTop: 8 }}>
              {c.windowOpen ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('wa.thread.window_open', {
                    at: c.windowExpiresAt ? formatDateTime(c.windowExpiresAt) : '',
                  })}
                </Typography.Text>
              ) : (
                <Alert
                  type="warning"
                  showIcon
                  message={t('wa.thread.window_closed')}
                  action={
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => {
                        setTemplateHint(undefined);
                        setModal('template');
                      }}
                    >
                      {t('wa.action.send_template')}
                    </Button>
                  }
                />
              )}
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                style={{ width: '100%', margin: '8px 0' }}
                placeholder={t('wa.quick.placeholder')}
                aria-label={t('wa.quick.placeholder')}
                value={null}
                loading={quick.isPending}
                options={(quick.data ?? []).map((q) => ({
                  value: q.body,
                  label: `${q.title} (${q.language})`,
                }))}
                onChange={(body: string | null) =>
                  body && setText((cur) => (cur ? `${cur}\n${body}` : body))
                }
                notFoundContent={t('wa.quick.none')}
              />
              <Flex gap={8} align="end">
                <Input.TextArea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  autoSize={{ minRows: 2, maxRows: 6 }}
                  maxLength={4096}
                  placeholder={t('wa.reply.placeholder')}
                  aria-label={t('wa.reply.placeholder')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      sendText();
                    }
                  }}
                />
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  loading={reply.isPending}
                  disabled={!text.trim()}
                  onClick={sendText}
                >
                  {t('wa.reply.send')}
                </Button>
              </Flex>
            </div>
          ) : (
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
              {t('wa.reply.no_permission')}
            </Typography.Text>
          )}

          {modal === 'template' && (
            <TemplatePicker
              language={language}
              hint={templateHint}
              onClose={() => setModal(null)}
              onSend={async (code, vars) => {
                await reply.mutateAsync({ templateCode: code, vars });
                notify.success(t('wa.msg.template_sent'));
                setModal(null);
              }}
            />
          )}
          {modal === 'assign' && (
            <AssignModal
              conversation={c}
              onClose={() => setModal(null)}
              onSubmit={async (employeeId) => {
                await act.mutateAsync({ path: 'assign', body: { employeeId } });
                notify.success(t('wa.msg.assigned'));
                setModal(null);
              }}
            />
          )}
          {modal === 'link' && (
            <LinkModal
              conversation={c}
              onClose={() => setModal(null)}
              onSubmit={async (body) => {
                await act.mutateAsync({ path: 'link', body });
                notify.success(t('wa.msg.linked'));
                setModal(null);
              }}
            />
          )}
          <ActionDialog
            open={modal === 'resolve'}
            title={t('wa.action.resolve')}
            okText={t('wa.action.resolve')}
            schema={z.object({ note: z.string().trim().max(300).optional() })}
            defaults={{ note: '' }}
            onClose={() => setModal(null)}
            onSubmit={async (v) => {
              await act.mutateAsync({ path: 'resolve', body: { note: v.note || undefined } });
              notify.success(t('wa.msg.resolved'));
            }}
          >
            {() => (
              <FormField
                name="note"
                label={t('wa.field.note')}
                render={(f, _i, fid) => (
                  <Input.TextArea
                    id={fid}
                    rows={2}
                    maxLength={300}
                    value={f.value ?? ''}
                    onChange={f.onChange}
                  />
                )}
              />
            )}
          </ActionDialog>
        </Card>
      )}
    </QueryState>
  );
}
