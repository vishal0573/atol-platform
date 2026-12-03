import { SendOutlined, StarFilled, StarOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Descriptions, Input, Typography } from 'antd';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { toAppError } from '@/api/problem';
import { useIdempotencyKey } from '@/api/idempotency';
import { useOnline } from '@/hooks/useOnline';
import { statusColours } from '@/theme';
import { withKey } from './idempotentPost';
import { DoneState, NotSentNotice, ProblemState, PublicLoading } from './PublicState';
import {
  classifyLinkError,
  isRetryableProblem,
  publicApi,
  type FeedbackLinkInfo,
  type LinkProblem,
} from './publicApi';

const STARS = [1, 2, 3, 4, 5] as const;
const BIG: React.CSSProperties = { minHeight: 56, fontSize: 18, width: '100%' };

/** Public client rating page (`/feedback/:token`): 1-5 stars with words, optional comment, one use. */
export default function FeedbackPublicPage() {
  const { token = '' } = useParams();
  const { t } = useTranslation();
  const online = useOnline();
  const idem = useIdempotencyKey();

  const info = useQuery({
    queryKey: ['public', 'feedback', token],
    queryFn: async () =>
      (await publicApi.get<FeedbackLinkInfo>(`/public/feedback/${encodeURIComponent(token)}`)).data,
    retry: false,
    staleTime: Infinity,
    meta: { silent: true },
  });

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<LinkProblem | null>(null);
  const [fatal, setFatal] = useState<LinkProblem | null>(null);
  const [done, setDone] = useState(false);
  const busy = useRef(false);

  const post = useMutation({
    meta: { silent: true },
    mutationFn: async (body: { rating: number; comment?: string }) =>
      (
        await publicApi.post(
          `/public/feedback/${encodeURIComponent(token)}`,
          body,
          withKey(idem.keyFor(body)),
        )
      ).data,
  });

  if (info.isPending) return <PublicLoading />;
  if (info.isError)
    return (
      <ProblemState problem={classifyLinkError(info.error)} onRetry={() => void info.refetch()} />
    );
  if (fatal) return <ProblemState problem={fatal} />;
  const d = info.data;

  if (done)
    return (
      <DoneState
        title={t('public.feedback.done_title')}
        body={t('public.feedback.done_body')}
        hint={t('public.feedback.done_close')}
      />
    );

  const submit = async () => {
    if (busy.current) return; // double tap
    if (rating < 1) {
      setError(t('public.feedback.rating_required'));
      return;
    }
    const text = comment.trim();
    if (text.length > 500) {
      setError(t('public.feedback.comment_long'));
      return;
    }
    setError(null);
    busy.current = true;
    setFailure(null);
    try {
      await post.mutateAsync({ rating, ...(text ? { comment: text } : {}) });
      idem.done();
      setDone(true);
    } catch (e) {
      const problem = classifyLinkError(toAppError(e));
      if (isRetryableProblem(problem)) setFailure(problem);
      else setFatal(problem);
    } finally {
      busy.current = false;
    }
  };

  const amber = statusColours.amber;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <Typography.Title level={2} style={{ margin: 0 }}>
        {t('public.feedback.title')}
      </Typography.Title>
      <Typography.Paragraph style={{ fontSize: 18, margin: 0 }}>
        {t('public.feedback.lead')}
      </Typography.Paragraph>
      <Descriptions
        bordered
        column={1}
        size="middle"
        styles={{ content: { fontSize: 18, fontWeight: 600 } }}
        items={[
          { key: 'p', label: t('public.feedback.f_number'), children: d.placementNumber },
          { key: 'r', label: t('public.feedback.f_route'), children: d.route },
          { key: 'c', label: t('public.feedback.f_client'), children: d.client },
        ]}
      />

      <div role="radiogroup" aria-label={t('public.feedback.rating_group')}>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          {STARS.map((n) => {
            const on = n <= rating;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${t('public.feedback.star', { count: n })}: ${t(`public.feedback.label.${n}`)}`}
                onClick={() => setRating(n)}
                style={{
                  flex: '1 1 0',
                  minWidth: 48,
                  minHeight: 64,
                  borderRadius: 12,
                  border: `2px solid ${on ? amber.solid : 'var(--atol-border)'}`,
                  background: on ? amber.tint : 'transparent',
                  color: on ? amber.text : 'inherit',
                  cursor: 'pointer',
                  fontSize: 18,
                  fontWeight: 700,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span aria-hidden style={{ fontSize: 28, color: on ? amber.solid : undefined }}>
                  {on ? <StarFilled /> : <StarOutlined />}
                </span>
                <span aria-hidden>{n}</span>
              </button>
            );
          })}
        </div>
        <div
          aria-live="polite"
          data-testid="rating-label"
          style={{
            minHeight: 32,
            marginTop: 8,
            fontSize: 22,
            fontWeight: 700,
            textAlign: 'center',
          }}
        >
          {rating ? t(`public.feedback.label.${rating}`) : t('public.feedback.pick')}
        </div>
      </div>

      <div>
        <label htmlFor="pf-comment" style={{ fontSize: 18, fontWeight: 600 }}>
          {t('public.feedback.comment_label')}
        </label>
        <Input.TextArea
          id="pf-comment"
          rows={4}
          maxLength={500}
          showCount
          value={comment}
          placeholder={t('public.feedback.comment_placeholder')}
          onChange={(e) => setComment(e.target.value)}
          style={{ fontSize: 18 }}
        />
      </div>

      {error && (
        <Typography.Text type="danger" role="alert" style={{ fontSize: 16 }}>
          {error}
        </Typography.Text>
      )}
      {failure && (
        <NotSentNotice
          title={t('public.feedback.not_sent_title')}
          body={
            failure === 'network'
              ? t('public.problem.network.body')
              : t('public.feedback.not_sent_body')
          }
          offline={failure === 'network'}
        />
      )}
      {!online && (
        <NotSentNotice
          title={t('public.feedback.not_sent_title')}
          body={t('public.offline')}
          offline
        />
      )}
      <Button
        type="primary"
        size="large"
        htmlType="submit"
        icon={<SendOutlined />}
        loading={post.isPending}
        disabled={post.isPending || !online}
        style={BIG}
      >
        {post.isPending ? t('public.feedback.sending') : t('public.feedback.submit')}
      </Button>
    </form>
  );
}
