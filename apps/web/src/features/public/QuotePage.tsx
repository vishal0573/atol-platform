import {
  ArrowLeftOutlined,
  CloseCircleOutlined,
  EnvironmentOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Descriptions, Input, InputNumber, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { formatIndianNumber, rupeesToPaise } from '@atol/shared';
import { z } from 'zod';
import { withKey } from './idempotentPost';
import { toAppError } from '@/api/problem';
import { useIdempotencyKey } from '@/api/idempotency';
import { useOnline } from '@/hooks/useOnline';
import { formatDateTime } from '@/lib/dates';
import { fullInr } from '@/lib/money';
import { applyDefaultLanguage } from './PublicLayout';
import { DoneState, NotSentNotice, ProblemState, PublicLoading } from './PublicState';
import {
  classifyLinkError,
  isRetryableProblem,
  publicApi,
  type LinkProblem,
  type QuoteLinkSummary,
} from './publicApi';

type Step = 'intro' | 'rate' | 'decline' | 'quoted' | 'declined';

const MAX_RATE_RUPEES = 100_000_000; // matches the API ceiling of 10,000,000,000 paise
const BIG: React.CSSProperties = { minHeight: 56, fontSize: 18, width: '100%' };

const schema = z.object({
  rate: z
    .number({ required_error: 'rate_required', invalid_type_error: 'rate_required' })
    .min(1, 'rate_required')
    .max(MAX_RATE_RUPEES, 'rate_max'),
  qty: z
    .number({ required_error: 'qty_range', invalid_type_error: 'qty_range' })
    .int('qty_range')
    .min(1, 'qty_range')
    .max(500, 'qty_range'),
  remarks: z.string().max(300, 'remarks_long'),
});

/** Public vendor quote page (`/q/:token`): one job per screen, one use per link. */
export default function QuotePage() {
  const { token = '' } = useParams();
  const { t } = useTranslation();
  const online = useOnline();
  const idem = useIdempotencyKey();

  const summary = useQuery({
    queryKey: ['public', 'quote-link', token],
    queryFn: async () =>
      (await publicApi.get<QuoteLinkSummary>(`/public/quote-links/${encodeURIComponent(token)}`))
        .data,
    retry: false,
    staleTime: Infinity,
    meta: { silent: true },
  });
  const data = summary.data;

  const [step, setStep] = useState<Step>('intro');
  const [rate, setRate] = useState<number | null>(null);
  const [qty, setQty] = useState<number | null>(null);
  const [remarks, setRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<LinkProblem | null>(null);
  const [fatal, setFatal] = useState<LinkProblem | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (data) {
      setQty((q) => q ?? data.qty);
      applyDefaultLanguage(data.language);
    }
  }, [data]);

  const post = useMutation({
    meta: { silent: true },
    mutationFn: async (v: { path: 'quotes' | 'decline'; body: object }) =>
      (
        await publicApi.post(
          `/public/quote-links/${encodeURIComponent(token)}/${v.path}`,
          v.body,
          withKey(idem.keyFor(v)),
        )
      ).data,
  });

  const send = async (path: 'quotes' | 'decline', body: object, next: Step) => {
    if (busy.current) return; // double tap
    busy.current = true;
    setFailure(null);
    try {
      await post.mutateAsync({ path, body });
      idem.done();
      setStep(next);
    } catch (e) {
      const err = toAppError(e);
      const problem = classifyLinkError(err);
      const rateErr = err.fieldErrors.find((f) => f.field === 'ratePaise');
      if (rateErr) setErrors({ rate: 'rate_max' });
      else if (isRetryableProblem(problem) || err.code === 'VALIDATION_FAILED') setFailure(problem);
      else setFatal(problem);
    } finally {
      busy.current = false;
    }
  };

  if (summary.isPending) return <PublicLoading />;
  if (summary.isError) {
    const p = classifyLinkError(summary.error);
    return <ProblemState problem={p} onRetry={() => void summary.refetch()} />;
  }
  if (fatal) return <ProblemState problem={fatal} />;
  const d = data!;

  const submitRate = () => {
    const parsed = schema.safeParse({
      rate: rate ?? undefined,
      qty: qty ?? undefined,
      remarks: remarks.trim(),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    void send(
      'quotes',
      {
        ratePaise: rupeesToPaise(parsed.data.rate),
        qtyAvailable: parsed.data.qty,
        availability: 'NOW',
        ...(parsed.data.remarks ? { remarks: parsed.data.remarks } : {}),
      },
      'quoted',
    );
  };

  const submitDecline = () => {
    const text = reason.trim();
    if (text.length > 200) {
      setErrors({ reason: 'reason_long' });
      return;
    }
    setErrors({});
    void send('decline', text ? { reason: text } : {}, 'declined');
  };

  const notSent = failure && (
    <NotSentNotice
      title={t('public.quote.not_sent_title')}
      body={
        failure === 'network' ? t('public.problem.network.body') : t('public.quote.not_sent_body')
      }
      offline={failure === 'network'}
    />
  );
  const offlineNotice = !online && (
    <NotSentNotice title={t('public.quote.not_sent_title')} body={t('public.offline')} offline />
  );
  const fieldError = (k: string) =>
    errors[k] ? (
      <Typography.Text type="danger" role="alert" style={{ fontSize: 16 }}>
        {t(`public.quote.err.${errors[k]}`)}
      </Typography.Text>
    ) : null;

  const ratePaise = rate ? rupeesToPaise(rate) : 0;
  const shownQty = qty && qty > 0 ? qty : d.qty;

  if (step === 'quoted')
    return (
      <DoneState
        title={t('public.quote.done_title')}
        body={t('public.quote.done_body')}
        hint={t('public.quote.done_close')}
      >
        <p style={{ margin: '12px 0 0', fontSize: 22, fontWeight: 700 }}>
          {t('public.quote.per_vehicle', { rate: fullInr(ratePaise) })}
        </p>
      </DoneState>
    );
  if (step === 'declined')
    return (
      <DoneState
        title={t('public.quote.declined_title')}
        body={t('public.quote.declined_body')}
        hint={t('public.quote.done_close')}
      />
    );

  if (step === 'rate')
    return (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submitRate();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          onClick={() => setStep('intro')}
          style={{ alignSelf: 'flex-start', minHeight: 48, paddingInline: 0 }}
        >
          {t('public.back')}
        </Button>
        <Typography.Title level={2} style={{ margin: 0 }}>
          {t('public.quote.rate_title')}
        </Typography.Title>
        <Typography.Text type="secondary" style={{ fontSize: 16 }}>
          {d.number} - {d.origin} - {d.destination} - {d.vehicleType}
        </Typography.Text>

        <div>
          <label htmlFor="pq-rate" style={{ fontSize: 18, fontWeight: 600 }}>
            {t('public.quote.rate_label')}
          </label>
          <InputNumber
            id="pq-rate"
            size="large"
            prefix={'₹'}
            controls={false}
            inputMode="numeric"
            min={0}
            max={MAX_RATE_RUPEES}
            precision={0}
            value={rate}
            status={errors['rate'] ? 'error' : undefined}
            onChange={(v) => setRate(typeof v === 'number' ? v : null)}
            formatter={(v) => (v === undefined ? '' : formatIndianNumber(Number(v)))}
            parser={(v) => Number((v ?? '').replace(/\D/g, ''))}
            style={{ ...BIG, fontSize: 28 }}
            aria-describedby="pq-rate-help"
          />
          <div id="pq-rate-help" style={{ fontSize: 16, color: 'inherit' }}>
            {t('public.quote.rate_help')}
          </div>
          {fieldError('rate')}
        </div>

        <div>
          <label htmlFor="pq-qty" style={{ fontSize: 18, fontWeight: 600 }}>
            {t('public.quote.qty_label')}
          </label>
          <InputNumber
            id="pq-qty"
            size="large"
            inputMode="numeric"
            min={1}
            max={500}
            precision={0}
            value={qty}
            status={errors['qty'] ? 'error' : undefined}
            onChange={(v) => setQty(typeof v === 'number' ? v : null)}
            style={{ ...BIG, fontSize: 24 }}
          />
          <div style={{ fontSize: 16 }}>{t('public.quote.qty_help', { count: d.qty })}</div>
          {fieldError('qty')}
        </div>

        <div>
          <label htmlFor="pq-remarks" style={{ fontSize: 18, fontWeight: 600 }}>
            {t('public.quote.remarks_label')}
          </label>
          <Input.TextArea
            id="pq-remarks"
            size="large"
            rows={3}
            maxLength={300}
            showCount
            value={remarks}
            placeholder={t('public.quote.remarks_placeholder')}
            onChange={(e) => setRemarks(e.target.value)}
            style={{ fontSize: 18 }}
          />
          {fieldError('remarks')}
        </div>

        {rate ? (
          <div
            data-testid="quote-total"
            aria-live="polite"
            style={{
              background: 'var(--status-blue-bg)',
              border: '2px solid var(--status-blue-solid)',
              borderRadius: 12,
              padding: 12,
              fontSize: 18,
            }}
          >
            <strong>{t('public.quote.check')}</strong>
            <div style={{ fontSize: 24, fontWeight: 700 }}>
              {t('public.quote.per_vehicle', { rate: fullInr(ratePaise) })}
            </div>
            <div>
              {t('public.quote.total', { count: shownQty, total: fullInr(ratePaise * shownQty) })}
            </div>
          </div>
        ) : null}

        {notSent}
        {offlineNotice}
        <Button
          type="primary"
          size="large"
          htmlType="submit"
          icon={<SendOutlined />}
          loading={post.isPending}
          disabled={post.isPending || !online}
          style={BIG}
        >
          {post.isPending ? t('public.quote.sending') : t('public.quote.submit')}
        </Button>
      </form>
    );

  if (step === 'decline')
    return (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submitDecline();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          onClick={() => setStep('intro')}
          style={{ alignSelf: 'flex-start', minHeight: 48, paddingInline: 0 }}
        >
          {t('public.back')}
        </Button>
        <Typography.Title level={2} style={{ margin: 0 }}>
          {t('public.quote.decline_title')}
        </Typography.Title>
        <Typography.Paragraph style={{ fontSize: 18, margin: 0 }}>
          {t('public.quote.decline_lead')}
        </Typography.Paragraph>
        <div>
          <label htmlFor="pq-reason" style={{ fontSize: 18, fontWeight: 600 }}>
            {t('public.quote.reason_label')}
          </label>
          <Input.TextArea
            id="pq-reason"
            rows={3}
            maxLength={200}
            showCount
            value={reason}
            placeholder={t('public.quote.reason_placeholder')}
            onChange={(e) => setReason(e.target.value)}
            style={{ fontSize: 18 }}
          />
          {fieldError('reason')}
        </div>
        {notSent}
        {offlineNotice}
        <Button
          danger
          type="primary"
          size="large"
          htmlType="submit"
          icon={<CloseCircleOutlined />}
          loading={post.isPending}
          disabled={post.isPending || !online}
          style={BIG}
        >
          {post.isPending ? t('public.quote.sending') : t('public.quote.decline_submit')}
        </Button>
      </form>
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Typography.Title level={2} style={{ margin: 0 }}>
        {t('public.quote.title')}
      </Typography.Title>
      <Typography.Paragraph style={{ fontSize: 18, margin: 0 }}>
        {t('public.quote.lead')}
      </Typography.Paragraph>
      <section
        aria-label={t('public.quote.details')}
        style={{ background: 'var(--atol-bg)', borderRadius: 12 }}
      >
        <Descriptions
          bordered
          column={1}
          size="middle"
          title={
            <span>
              <EnvironmentOutlined /> {t('public.quote.details')}
            </span>
          }
          styles={{ label: { fontSize: 16 }, content: { fontSize: 18, fontWeight: 600 } }}
          items={[
            { key: 'n', label: t('public.quote.number'), children: d.number },
            {
              key: 'r',
              label: t('public.quote.route'),
              children: `${d.origin} - ${d.destination}`,
            },
            { key: 'v', label: t('public.quote.vehicle'), children: d.vehicleType },
            { key: 'q', label: t('public.quote.qty'), children: formatIndianNumber(d.qty) },
            ...(d.deadlineAt
              ? [
                  {
                    key: 'd',
                    label: t('public.quote.deadline'),
                    children: formatDateTime(d.deadlineAt),
                  },
                ]
              : []),
          ]}
        />
      </section>
      <Button
        type="primary"
        size="large"
        icon={<SendOutlined />}
        style={BIG}
        onClick={() => setStep('rate')}
      >
        {t('public.quote.send_rate')}
      </Button>
      <Button
        size="large"
        danger
        icon={<CloseCircleOutlined />}
        style={BIG}
        onClick={() => setStep('decline')}
      >
        {t('public.quote.cannot')}
      </Button>
    </div>
  );
}
