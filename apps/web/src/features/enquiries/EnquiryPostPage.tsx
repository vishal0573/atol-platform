import { EditOutlined, SendOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Descriptions, Input, List, Modal, Space, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { ErrorState } from '@/components/ErrorState';
import { PageSkeleton } from '@/components/PageSkeleton';
import { QueryState } from '@/components/QueryState';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useOptionLabel } from '@/hooks/useOptions';
import { formatDateTime } from '@/lib/dates';
import { ActionDialog } from './ActionDialog';
import { demandKeys, ifMatch, useEnquiry, type Enquiry, type RecipientPreview } from './api';
import { DateTimeInput } from './fields';
import { applyDemandErrors } from './formErrors';
import { RecipientReview } from './RecipientReview';
import { EnquiryStatus, routeSummary } from './shared';
import type { EnquiryStatus as EnquiryStatusCode } from './api';
import { FormField } from '@/components/Form';
import { z } from 'zod';
import dayjs from 'dayjs';

interface DuplicateItem {
  id: string;
  number: string;
  status: EnquiryStatusCode;
  owner: string;
}

interface PendingConfirm {
  warnings: string[];
  duplicates: string[];
  items: DuplicateItem[];
  /** Duplicates the user may not open (outside the data scope): only counted. */
  hidden: number;
}

/** W-ENQ-05: review the matched recipients, take people out, then post now or schedule. */
export default function EnquiryPostPage() {
  const { id = '' } = useParams();
  const query = useEnquiry(id);
  const { t } = useTranslation();
  return (
    <PageContainer title={t('enq.post.title')}>
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(e) => <PostReview enquiry={e} />}
      </QueryState>
    </PageContainer>
  );
}

function PostReview({ enquiry }: { enquiry: Enquiry }) {
  const { t } = useTranslation();
  const typeLabel = useOptionLabel('ENQUIRY_TYPE');
  const navigate = useNavigate();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [reason, setReason] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [postError, setPostError] = useState<string[]>([]);
  const editable = enquiry.status === 'DRAFT' || enquiry.status === 'SCHEDULED';

  const preview = useQuery({
    queryKey: ['enquiries', 'post-preview', enquiry.id, enquiry.version],
    enabled: editable,
    retry: false,
    queryFn: async () =>
      (
        await api.post<RecipientPreview>(
          `/enquiries/${enquiry.id}/post`,
          { version: enquiry.version },
          { params: { dryRun: true } },
        )
      ).data,
  });

  const post = useIdempotentMutation<{ confirm?: string[]; duplicateReason?: string }, Enquiry>({
    mutationFn: async (extra, config) =>
      (
        await api.post<Enquiry>(
          `/enquiries/${enquiry.id}/post`,
          { version: enquiry.version, removeRecipientKeys: [...removed], ...extra },
          ifMatch(enquiry.version, config),
        )
      ).data,
    invalidate: [demandKeys.enquiries as unknown as string[]],
  });

  const send = async (extra: { confirm?: string[]; duplicateReason?: string } = {}) => {
    setPostError([]);
    try {
      const saved = await post.mutateAsync(extra);
      notify.success(t('enq.post.posted', { number: saved.number }));
      navigate(`/enquiries/${saved.id}`, { replace: true });
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'CONFIRMATION_REQUIRED') {
        const warnings = Array.isArray(err.params['warnings'])
          ? (err.params['warnings'] as string[])
          : [];
        const duplicates = Array.isArray(err.params['duplicates'])
          ? (err.params['duplicates'] as string[])
          : [];
        const items = Array.isArray(err.params['duplicateItems'])
          ? (err.params['duplicateItems'] as DuplicateItem[])
          : [];
        const hidden = Number(err.params['duplicatesHidden'] ?? 0) || 0;
        setReason('');
        setPending({ warnings, duplicates, items, hidden });
        return;
      }
      setPostError(applyDemandErrors(null, e).messages);
    }
  };

  const schedule = useIdempotentMutation<{ postAt: string }, Enquiry>({
    mutationFn: async (v, config) =>
      (
        await api.post<Enquiry>(
          `/enquiries/${enquiry.id}/schedule`,
          { version: enquiry.version, postAt: v.postAt },
          ifMatch(enquiry.version, config),
        )
      ).data,
    invalidate: [demandKeys.enquiries as unknown as string[]],
  });

  if (!editable) {
    return (
      <Alert
        showIcon
        type="info"
        message={t('enq.post.already', { number: enquiry.number })}
        action={
          <Link to={`/enquiries/${enquiry.id}`}>
            <Button size="small">{t('enq.action.open')}</Button>
          </Link>
        }
      />
    );
  }

  const blocked = preview.isError && toAppError(preview.error).code === 'VALIDATION_FAILED';
  const sending = (preview.data?.recipients.length ?? 0) - removed.size;
  const needsDup = pending?.warnings.includes('DUPLICATE');

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small">
        <Descriptions
          size="small"
          column={{ xs: 1, md: 2 }}
          items={[
            { key: 'n', label: t('enq.field.number'), children: enquiry.number },
            { key: 'c', label: t('enq.field.client'), children: enquiry.client.name },
            { key: 't', label: t('enq.field.type'), children: typeLabel(enquiry.type) },
            {
              key: 'r',
              label: t('enq.field.route'),
              children:
                routeSummary(enquiry, (n) => t('enq.list.more_lanes', { count: n })) ||
                t('common.dash'),
            },
            {
              key: 'q',
              label: t('enq.field.vehicles'),
              children: enquiry.totalQty || t('common.dash'),
            },
            { key: 's', label: t('enq.field.status'), children: <EnquiryStatus e={enquiry} /> },
            ...(enquiry.scheduledFor
              ? [
                  {
                    key: 'sf',
                    label: t('enq.field.scheduled_for'),
                    children: formatDateTime(enquiry.scheduledFor),
                  },
                ]
              : []),
          ]}
        />
        <Link to={`/enquiries/${enquiry.id}/edit`}>
          <Button icon={<EditOutlined />} size="small" style={{ marginTop: 8 }}>
            {t('enq.post.edit_details')}
          </Button>
        </Link>
      </Card>

      {postError.length > 0 && (
        <Alert type="error" showIcon role="alert" message={postError.join(' ')} />
      )}

      {preview.isPending && <PageSkeleton variant="list" rows={4} />}
      {blocked && (
        <Alert
          type="error"
          showIcon
          role="alert"
          message={t('enq.post.blocked')}
          description={
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              {applyDemandErrors(null, preview.error).messages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          }
        />
      )}
      {preview.isError && !blocked && (
        <ErrorState
          error={preview.error}
          onRetry={() => void preview.refetch()}
          retrying={preview.isFetching}
        />
      )}
      {preview.data && (
        <RecipientReview
          preview={preview.data}
          removed={removed}
          disabled={post.isPending}
          onToggle={(key) =>
            setRemoved((s) => {
              const n = new Set(s);
              if (n.has(key)) n.delete(key);
              else n.add(key);
              return n;
            })
          }
        />
      )}

      <div className="sticky-actions">
        <Button
          type="primary"
          size="large"
          icon={<SendOutlined />}
          loading={post.isPending}
          disabled={!preview.data || sending < 1}
          onClick={() => void send()}
        >
          {t('enq.post.send')}
        </Button>
        <Button
          size="large"
          disabled={!preview.data || post.isPending}
          onClick={() => setScheduleOpen(true)}
        >
          {t('enq.post.schedule')}
        </Button>
        <Button
          size="large"
          disabled={post.isPending}
          onClick={() => navigate(`/enquiries/${enquiry.id}`)}
        >
          {t('enq.post.later')}
        </Button>
      </div>

      <Modal
        open={!!pending}
        title={t('enq.confirm.title')}
        onCancel={() => setPending(null)}
        okText={t('enq.confirm.post_anyway')}
        cancelText={t('enq.confirm.go_back')}
        confirmLoading={post.isPending}
        okButtonProps={{ disabled: !!needsDup && reason.trim().length < 1 }}
        onOk={async () => {
          const warnings = pending?.warnings ?? [];
          setPending(null);
          await send({ confirm: warnings, duplicateReason: needsDup ? reason.trim() : undefined });
        }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          {pending?.warnings.map((w) => (
            <Alert
              key={w}
              type="warning"
              showIcon
              message={t(`enq.warning.${w}`, { defaultValue: w })}
            />
          ))}
          {needsDup && (
            <>
              {pending && pending.items.length > 0 ? (
                <List
                  size="small"
                  bordered
                  aria-label={t('enq.duplicate.list')}
                  dataSource={pending.items}
                  renderItem={(d) => (
                    <List.Item
                      key={d.id}
                      actions={[
                        <Link key="open" to={`/enquiries/${d.id}`} target="_blank" rel="noreferrer">
                          {t('enq.duplicate.open_existing')}
                        </Link>,
                      ]}
                    >
                      <Space wrap>
                        <Typography.Text strong>{d.number}</Typography.Text>
                        <EnquiryStatus
                          e={{
                            status: d.status,
                            flags: { rateNotUpdated: false, rateSentLate: false },
                          }}
                        />
                        <Typography.Text type="secondary">
                          {t('enq.duplicate.owner', { name: d.owner })}
                        </Typography.Text>
                      </Space>
                    </List.Item>
                  )}
                />
              ) : (
                pending &&
                pending.duplicates.length > 0 && (
                  <Typography.Text>
                    {t('enq.confirm.similar', { numbers: pending.duplicates.join(', ') })}
                  </Typography.Text>
                )
              )}
              {pending && pending.hidden > 0 && (
                <Typography.Text type="secondary">
                  {t('enq.duplicate.hidden', { count: pending.hidden })}
                </Typography.Text>
              )}
              <label htmlFor="dup-reason">{t('enq.confirm.reason_label')}</label>
              <Input.TextArea
                id="dup-reason"
                rows={2}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </>
          )}
        </Space>
      </Modal>

      <ActionDialog
        open={scheduleOpen}
        title={t('enq.post.schedule')}
        okText={t('enq.post.schedule_ok')}
        schema={z.object({
          postAt: z
            .string({ required_error: 'val.required' })
            .min(1, 'val.required')
            .refine((v) => dayjs(v).isAfter(dayjs()), 'enq.val.schedule_past'),
        })}
        defaults={{ postAt: undefined }}
        onClose={() => setScheduleOpen(false)}
        onConflict={() => window.location.reload()}
        onSubmit={async (v) => {
          await schedule.mutateAsync({ postAt: dayjs(v.postAt).toISOString() });
          notify.success(t('enq.post.scheduled'));
          navigate(`/enquiries/${enquiry.id}`, { replace: true });
        }}
      >
        {() => (
          <FormField
            name="postAt"
            label={t('enq.post.schedule_at')}
            render={(field, invalid, id) => (
              <DateTimeInput
                id={id}
                value={field.value as string | undefined}
                onChange={field.onChange}
                invalid={invalid}
              />
            )}
          />
        )}
      </ActionDialog>
    </Space>
  );
}
