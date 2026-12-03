import { DeleteOutlined, RobotOutlined, SaveOutlined, SendOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Flex,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { errorMessage, handleApiError } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { aiUnavailableKey } from '@/features/ai/api';
import { AiSuggestion } from '@/features/ai/AiSuggestion';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useOnline } from '@/hooks/useOnline';
import { usePermission } from '@/hooks/usePermission';
import {
  findPlaceholders,
  emailKeys,
  type AiDraftResult,
  type EmailMessage,
  type ThreadDetail,
} from './api';

const rePrefix = (s: string) => (/^re:/i.test(s.trim()) ? s : `Re: ${s}`);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Snapshot {
  subject: string;
  body: string;
  to: string[];
  cc: string[];
}

/**
 * Reply composer (M18 US-M18-06, ATOL-507). The AI writes a DRAFT that the person reads, edits and approves; sending
 * is always a separate human click inside the review dialog, with an approval tick and an Idempotency-Key. Without
 * AI (off, over budget, no consent) the same composer works by hand.
 */
export function Composer({ thread }: { thread: ThreadDetail }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const online = useOnline();
  const canAi = usePermission('ai.use');
  const existing: EmailMessage | undefined = thread.emailMessages.find((m) => m.isDraft);

  const initial: Snapshot = {
    subject: existing?.subject ?? rePrefix(thread.subject),
    body: existing?.bodyText ?? '',
    to: existing?.toAddrs ?? (thread.senderAddr ? [thread.senderAddr] : []),
    cc: existing?.ccAddrs ?? [],
  };
  const [draftId, setDraftId] = useState<string | null>(existing?.id ?? null);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [to, setTo] = useState<string[]>(initial.to);
  const [cc, setCc] = useState<string[]>(initial.cc);
  const saved = useRef<Snapshot | null>(existing ? initial : null);
  const [ai, setAi] = useState<{
    requestId: string;
    original: string;
    assumptions: string[];
    questions: string[];
  } | null>(
    existing?.aiRequestId
      ? {
          requestId: existing.aiRequestId,
          original: existing.aiDraftBody ?? '',
          assumptions: [],
          questions: [],
        }
      : null,
  );
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [tone, setTone] = useState<'formal' | 'friendly' | 'brief'>('formal');
  const [intent, setIntent] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiHint, setAiHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState(false);
  const [approved, setApproved] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const connected = thread.account.status === 'CONNECTED';
  const snapshot: Snapshot = { subject, body, to, cc };
  const dirty = !saved.current || JSON.stringify(saved.current) !== JSON.stringify(snapshot);
  const placeholders = findPlaceholders(body);
  const badAddr = [...to, ...cc].filter((a) => !EMAIL_RE.test(a));
  const edited = ai !== null && ai.original !== '' && body !== ai.original;
  const problems: string[] = [];
  if (!to.length) problems.push(t('email.composer.err_to'));
  if (badAddr.length) problems.push(t('email.composer.err_address', { list: badAddr.join(', ') }));
  if (!body.trim()) problems.push(t('email.composer.err_body'));
  if (!subject.trim()) problems.push(t('email.composer.err_subject'));
  if (placeholders.length)
    problems.push(t('email.composer.err_placeholder', { list: placeholders.join(', ') }));

  const adopt = (m: EmailMessage) => {
    setDraftId(m.id);
    setSubject(m.subject);
    setBody(m.bodyText);
    setTo(m.toAddrs);
    setCc(m.ccAddrs);
    saved.current = { subject: m.subject, body: m.bodyText, to: m.toAddrs, cc: m.ccAddrs };
  };

  const reset = () => {
    setDraftId(null);
    setBody('');
    setSubject(rePrefix(thread.subject));
    setTo(thread.senderAddr ? [thread.senderAddr] : []);
    setCc([]);
    setAi(null);
    setApproved(false);
    setReview(false);
    saved.current = null;
  };

  /** Create or update the draft on the server; returns its id. */
  const save = async (): Promise<string> => {
    const payload = { subject: subject.trim(), body, to, cc };
    if (draftId) {
      await api.patch(`/email/messages/${draftId}`, payload);
      saved.current = snapshot;
      return draftId;
    }
    const res = await api.post<EmailMessage>(`/email/threads/${thread.id}/messages`, payload);
    setDraftId(res.data.id);
    saved.current = snapshot;
    return res.data.id;
  };

  const saveClick = async () => {
    setSaving(true);
    try {
      await save();
      notify.success(t('email.composer.saved'));
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  };

  const runAi = async () => {
    setAiHint(null);
    setAiBusy(true);
    try {
      const res = await api.post<AiDraftResult>(`/email/threads/${thread.id}/draft`, {
        language,
        tone,
        ...(intent.trim() ? { intent: intent.trim() } : {}),
      });
      const previous = draftId;
      adopt(res.data.message);
      setAi({
        requestId: res.data.message.aiRequestId ?? '',
        original: res.data.message.aiDraftBody ?? res.data.message.bodyText,
        assumptions: res.data.assumptions,
        questions: res.data.questionsForUser,
      });
      if (previous && previous !== res.data.message.id)
        await api.delete(`/email/messages/${previous}`).catch(() => undefined);
      void qc.invalidateQueries({ queryKey: emailKeys.thread(thread.id) });
    } catch (e) {
      const key = aiUnavailableKey(e);
      if (key) setAiHint(t(key));
      else handleApiError(e);
    } finally {
      setAiBusy(false);
    }
  };

  const askAi = () => {
    if (body.trim() && !ai) {
      modal.confirm({
        title: t('email.composer.replace_title'),
        content: t('email.composer.replace_body'),
        okText: t('email.composer.ai_draft'),
        cancelText: t('common.button.cancel'),
        onOk: () => runAi(),
      });
      return;
    }
    void runAi();
  };

  const discard = () =>
    modal.confirm({
      title: t('email.composer.discard_title'),
      content: ai ? t('email.composer.discard_ai') : t('email.composer.discard_body'),
      okText: t('email.composer.discard'),
      okButtonProps: { danger: true },
      cancelText: t('common.button.cancel'),
      onOk: async () => {
        try {
          if (draftId) await api.delete(`/email/messages/${draftId}`);
          reset();
          void qc.invalidateQueries({ queryKey: emailKeys.thread(thread.id) });
        } catch (e) {
          handleApiError(e);
        }
      },
    });

  const send = useIdempotentMutation<{ id: string }, unknown>({
    mutationFn: async ({ id }, config) =>
      (await api.post(`/email/messages/${id}/send`, {}, config)).data,
    invalidate: [emailKeys.all as unknown as string[]],
  });

  /** The only place that sends, and only after the person ticked the approval in the review dialog. */
  const confirmSend = async () => {
    if (!approved || problems.length || send.isPending) return;
    setSendError(null);
    try {
      const id = dirty || !draftId ? await save() : draftId;
      await send.mutateAsync({ id });
      notify.success(t('email.composer.sent'));
      reset();
    } catch (e) {
      setSendError(errorMessage(toAppError(e)));
    }
  };

  return (
    <Card size="small" title={t('email.composer.title')} data-testid="email-composer">
      {!connected && (
        <Alert
          style={{ marginBottom: 8 }}
          type="warning"
          showIcon
          message={t('email.composer.not_connected_title')}
          description={t('email.composer.not_connected_body')}
        />
      )}

      {canAi && (
        <Flex gap={8} wrap align="center" style={{ marginBottom: 8 }}>
          <Select
            size="small"
            value={language}
            onChange={setLanguage}
            aria-label={t('email.composer.language')}
            style={{ minWidth: 110 }}
            options={[
              { value: 'en', label: t('email.composer.lang_en') },
              { value: 'hi', label: t('email.composer.lang_hi') },
            ]}
          />
          <Select
            size="small"
            value={tone}
            onChange={setTone}
            aria-label={t('email.composer.tone')}
            style={{ minWidth: 110 }}
            options={(['formal', 'friendly', 'brief'] as const).map((v) => ({
              value: v,
              label: t(`email.composer.tone_${v}`),
            }))}
          />
          <Input
            size="small"
            value={intent}
            onChange={(e) => setIntent(e.target.value)}
            maxLength={1000}
            placeholder={t('email.composer.intent')}
            aria-label={t('email.composer.intent')}
            style={{ flex: '1 1 180px', minWidth: 160 }}
          />
          <Button icon={<RobotOutlined />} loading={aiBusy} onClick={askAi}>
            {t('email.composer.ai_draft')}
          </Button>
        </Flex>
      )}
      {aiHint && (
        <Alert
          data-testid="ai-unavailable"
          style={{ marginBottom: 8 }}
          type="warning"
          showIcon
          closable
          onClose={() => setAiHint(null)}
          message={aiHint}
          description={t('email.composer.manual_ok')}
        />
      )}

      {ai && (
        <div style={{ marginBottom: 8 }}>
          <AiSuggestion
            title={t('email.composer.ai_title')}
            requestId={null}
            extra={
              edited ? (
                <Tag color="blue">{t('email.composer.edited')}</Tag>
              ) : (
                <Tag>{t('email.composer.unedited')}</Tag>
              )
            }
          >
            <Typography.Text>{t('email.composer.ai_note')}</Typography.Text>
            {ai.assumptions.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <Typography.Text strong>{t('email.composer.assumptions')}</Typography.Text>
                <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                  {ai.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            {ai.questions.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <Typography.Text strong>{t('email.composer.questions')}</Typography.Text>
                <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                  {ai.questions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </AiSuggestion>
        </div>
      )}

      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Select
          mode="tags"
          tokenSeparators={[',', ';', ' ']}
          open={false}
          value={to}
          onChange={setTo}
          style={{ width: '100%' }}
          placeholder={t('email.composer.to')}
          aria-label={t('email.composer.to')}
          status={badAddr.some((a) => to.includes(a)) ? 'error' : undefined}
        />
        <Select
          mode="tags"
          tokenSeparators={[',', ';', ' ']}
          open={false}
          value={cc}
          onChange={setCc}
          style={{ width: '100%' }}
          placeholder={t('email.composer.cc')}
          aria-label={t('email.composer.cc')}
          status={badAddr.some((a) => cc.includes(a)) ? 'error' : undefined}
        />
        <Input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          maxLength={300}
          aria-label={t('email.composer.subject')}
          placeholder={t('email.composer.subject')}
        />
        <Input.TextArea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          autoSize={{ minRows: 6, maxRows: 16 }}
          maxLength={20000}
          aria-label={t('email.composer.body')}
          placeholder={t('email.composer.body_placeholder')}
        />
        {placeholders.length > 0 && (
          <Alert
            type="warning"
            showIcon
            message={t('email.composer.placeholder_title')}
            description={t('email.composer.err_placeholder', { list: placeholders.join(', ') })}
          />
        )}
        <Flex gap={8} wrap justify="space-between">
          <Button danger icon={<DeleteOutlined />} onClick={discard} disabled={!draftId && !body}>
            {t('email.composer.discard')}
          </Button>
          <Space wrap>
            <Button
              icon={<SaveOutlined />}
              loading={saving}
              disabled={!body.trim() || !dirty}
              onClick={() => void saveClick()}
            >
              {t('email.composer.save_draft')}
            </Button>
            <Button
              type="primary"
              icon={<SendOutlined />}
              disabled={!connected || !online || !body.trim()}
              onClick={() => {
                setApproved(false);
                setSendError(null);
                setReview(true);
              }}
            >
              {t('email.composer.review_send')}
            </Button>
          </Space>
        </Flex>
        {!online && <Typography.Text type="warning">{t('email.composer.offline')}</Typography.Text>}
      </Space>

      <Modal
        open={review}
        title={t('email.composer.review_title')}
        onCancel={() => !send.isPending && setReview(false)}
        maskClosable={false}
        destroyOnHidden
        footer={[
          <Button key="back" onClick={() => setReview(false)} disabled={send.isPending}>
            {t('email.composer.back_to_edit')}
          </Button>,
          <Button
            key="send"
            type="primary"
            icon={<SendOutlined />}
            loading={send.isPending}
            disabled={!approved || problems.length > 0}
            onClick={() => void confirmSend()}
          >
            {t('email.composer.send_now')}
          </Button>,
        ]}
      >
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {ai && (
            <Typography.Text type="secondary">{t('email.composer.review_ai')}</Typography.Text>
          )}
          <div>
            <Typography.Text type="secondary">{t('email.composer.from')}: </Typography.Text>
            {thread.account.address}
          </div>
          <div style={{ overflowWrap: 'anywhere' }}>
            <Typography.Text type="secondary">{t('email.composer.to')}: </Typography.Text>
            {to.join(', ')}
            {cc.length > 0 && (
              <>
                <br />
                <Typography.Text type="secondary">{t('email.composer.cc')}: </Typography.Text>
                {cc.join(', ')}
              </>
            )}
          </div>
          <div>
            <Typography.Text type="secondary">{t('email.composer.subject')}: </Typography.Text>
            <b>{subject}</b>
          </div>
          <div
            style={{
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              maxHeight: 240,
              overflowY: 'auto',
              border: '1px solid var(--atol-border)',
              borderRadius: 6,
              padding: 8,
            }}
            data-testid="review-body"
          >
            {body}
          </div>
          {problems.length > 0 && <Alert type="error" showIcon message={problems.join(' ')} />}
          {sendError && (
            <Alert
              type="error"
              showIcon
              message={sendError}
              description={t('email.composer.not_sent')}
            />
          )}
          <Checkbox checked={approved} onChange={(e) => setApproved(e.target.checked)}>
            {t('email.composer.approve')}
          </Checkbox>
        </Space>
      </Modal>
    </Card>
  );
}
