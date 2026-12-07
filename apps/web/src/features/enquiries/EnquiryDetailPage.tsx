import {
  CheckCircleOutlined,
  CopyOutlined,
  EditOutlined,
  FieldTimeOutlined,
  FileDoneOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  RetweetOutlined,
  SendOutlined,
  StopOutlined,
  SwapRightOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import { RecordHistoryButton } from '@/features/audit/RecordHistory';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Flex,
  Input,
  List,
  Progress,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { RateCell } from '@/components/RateCell';
import { StatusChip } from '@/components/StatusChip';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { useAuthStore } from '@/stores/authStore';
import { ActionDialog } from './ActionDialog';
import {
  POLL_MS,
  demandKeys,
  ifMatch,
  useEnquiry,
  useEnquiryRecipients,
  useEnquiryTimeline,
  type Enquiry,
  type EnquiryLine,
  type SentRecipient,
  type TimelineRow,
} from './api';
import { AttachmentsTab } from './AttachmentsTab';
import { useCopyAndEdit } from './copy';
import { DateTimeInput } from './fields';
import { useRequirementLive } from './live';
import { ReasonSelect, reasonLabel } from './pickers';
import { SourceTag } from './SourceTag';
import { EnquiryStatus, PriorityTag, humanize } from './shared';
import { formatMobile } from '@/lib/phone';
import { QuoteGridTab } from '@/features/quotes/QuoteGrid';

type Dialog = 'pause' | 'extend' | 'rate_sent' | 'close' | 'cancel' | 'reopen' | 'convert' | null;

const reasonId = z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required');
const remarks = z
  .string()
  .trim()
  .max(300, vmsg('val.max_length', { n: 300 }))
  .optional();
const invalidateKeys = [
  demandKeys.enquiries as unknown as string[],
  demandKeys.placements as unknown as string[],
];

/** W-ENQ-06: enquiry record with lifecycle actions driven by the server's `actions[]`. */
export default function EnquiryDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { connected } = useRequirementLive();
  const query = useEnquiry(id, connected ? false : POLL_MS);
  return (
    <PageContainer
      title={query.data?.number ?? t('enq.detail.title')}
      extra={query.data ? <RecordHistoryButton entity="Enquiry" id={query.data.id} /> : undefined}
      breadcrumb={{
        items: [
          { title: <Link to="/enquiries">{t('enq.list.title')}</Link> },
          { title: query.data?.number ?? '' },
        ],
      }}
    >
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(e) => <Detail e={e} refetch={() => void query.refetch()} />}
      </QueryState>
    </PageContainer>
  );
}

function Detail({ e, refetch }: { e: Enquiry; refetch: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const canPost = usePermission('enquiries.post');
  const canCreate = usePermission('enquiries.create');
  const copier = useCopyAndEdit();
  const canClose = usePermission('enquiries.close');
  const canRateSent = usePermission('enquiries.rate_sent');
  const canConvertA = usePermission('enquiries.convert');
  const canConvertB = usePermission('placements.create');
  const canQuotes = usePermission('quotes.view_all');
  const canClientRate = useAuthStore((s) => !!s.me?.fieldGroups?.includes('client_rate'));
  const has = (a: string) => e.actions.includes(a);

  const act = useIdempotentMutation<{ path: string; body: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (
        await api.post(
          `/enquiries/${e.id}/${path}`,
          { version: e.version, ...body },
          ifMatch(e.version, config),
        )
      ).data,
    invalidate: invalidateKeys,
  });
  const quick = async (path: string, okKey: string) => {
    try {
      await act.mutateAsync({ path, body: {} });
      notify.success(t(okKey));
    } catch {
      /* the query client shows the translated error toast */
    }
  };

  const closeOutcomes = (['WON', 'LOST', 'NO_RESPONSE'] as const).filter((o) =>
    has(o === 'WON' ? 'close_won' : o === 'LOST' ? 'close_lost' : 'close_no_response'),
  );

  const buttons: JSX.Element[] = [];
  const btn = (
    key: string,
    label: string,
    icon: JSX.Element,
    onClick: () => void,
    opts: { primary?: boolean; danger?: boolean } = {},
  ) =>
    buttons.push(
      <Button
        key={key}
        icon={icon}
        type={opts.primary ? 'primary' : 'default'}
        danger={opts.danger}
        onClick={onClick}
        disabled={act.isPending || copier.pending}
      >
        {label}
      </Button>,
    );
  if (canPost && (has('post') || has('schedule'))) {
    btn(
      'post',
      t('enq.action.review_post'),
      <SendOutlined />,
      () => navigate(`/enquiries/${e.id}/post`),
      {
        primary: true,
      },
    );
  }
  // editing a draft is `enquiries.create` on the server (PATCH), posting is `enquiries.post`
  if (canCreate && (has('post') || has('schedule')))
    btn('edit', t('enq.action.edit'), <EditOutlined />, () => navigate(`/enquiries/${e.id}/edit`));
  if (canPost && has('unschedule'))
    btn(
      'unschedule',
      t('enq.action.unschedule'),
      <UndoOutlined />,
      () => void quick('unschedule', 'enq.msg.unscheduled'),
    );
  if (canRateSent && has('mark_rate_sent'))
    btn(
      'rate_sent',
      t('enq.action.rate_sent'),
      <FileDoneOutlined />,
      () => setDialog('rate_sent'),
      { primary: true },
    );
  if (canConvertA && canConvertB && has('convert') && e.remainingQty > 0)
    btn('convert', t('enq.action.convert'), <RetweetOutlined />, () => setDialog('convert'), {
      primary: !has('mark_rate_sent'),
    });
  if (canPost && has('pause'))
    btn('pause', t('enq.action.pause'), <PauseCircleOutlined />, () => setDialog('pause'));
  if (canPost && has('resume'))
    btn(
      'resume',
      t('enq.action.resume'),
      <PlayCircleOutlined />,
      () => void quick('resume', 'enq.msg.resumed'),
    );
  if (canPost && has('pause'))
    btn('extend', t('enq.action.extend'), <FieldTimeOutlined />, () => setDialog('extend'));
  if (canClose && closeOutcomes.length > 0)
    btn('close', t('enq.action.close'), <CheckCircleOutlined />, () => setDialog('close'));
  if (has('reopen'))
    btn('reopen', t('enq.action.reopen'), <UndoOutlined />, () => setDialog('reopen'));
  if (canCreate) btn('copy', t('enq.action.copy'), <CopyOutlined />, () => void copier.copy(e.id));
  if (canClose && has('cancel'))
    btn(
      'cancel',
      t('enq.action.cancel'),
      <StopOutlined />,
      () => {
        setNeedsConfirm(false);
        setDialog('cancel');
      },
      { danger: true },
    );

  const close = () => setDialog(null);
  const conflict = () => {
    close();
    refetch();
  };
  const done = (msgKey: string) => notify.success(t(msgKey));

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {e.flags.rateNotUpdated && (
        <Alert
          type="error"
          showIcon
          message={t('enq.detail.rate_not_updated')}
          description={
            e.rateDueAt
              ? t('enq.detail.rate_was_due', { at: formatDateTime(e.rateDueAt) })
              : undefined
          }
        />
      )}
      {e.flags.rateSentLate && !e.flags.rateNotUpdated && (
        <Alert type="warning" showIcon message={t('enq.detail.rate_sent_late')} />
      )}

      <Card size="small">
        <Flex justify="space-between" wrap gap={8} align="start">
          <Space wrap>
            <EnquiryStatus e={e} />
            <PriorityTag priority={e.priority} />
            <Tag>{t(`enq.type.${e.type}`)}</Tag>
          </Space>
          <Space
            wrap
            data-testid="enquiry-actions"
            role="group"
            aria-label={t('enq.detail.actions')}
          >
            {buttons}
          </Space>
        </Flex>
        <Descriptions
          size="small"
          style={{ marginTop: 12 }}
          column={{ xs: 1, md: 2, xl: 3 }}
          items={[
            { key: 'c', label: t('enq.field.client'), children: e.client.name },
            {
              key: 'ct',
              label: t('enq.field.contact'),
              children: e.clientContact
                ? `${e.clientContact.name}${e.clientContact.mobile ? ` (${formatMobile(e.clientContact.mobile)})` : ''}`
                : t('common.dash'),
            },
            { key: 'b', label: t('enq.field.branch'), children: e.branch.name },
            { key: 'o', label: t('enq.field.owner'), children: e.owner.name },
            { key: 'q', label: t('enq.field.vehicles'), children: `${e.totalQty}` },
            {
              key: 'dl',
              label: t('enq.field.quote_deadline'),
              children: e.quoteDeadlineAt ? formatDateTime(e.quoteDeadlineAt) : t('common.dash'),
            },
            ...(e.postedAt
              ? [
                  {
                    key: 'p',
                    label: t('enq.field.posted_at'),
                    children: formatDateTime(e.postedAt),
                  },
                ]
              : []),
            ...(e.scheduledFor
              ? [
                  {
                    key: 'sf',
                    label: t('enq.field.scheduled_for'),
                    children: formatDateTime(e.scheduledFor),
                  },
                ]
              : []),
            ...(e.rateSentAt
              ? [
                  {
                    key: 'rs',
                    label: t('enq.field.rate_sent_at'),
                    children: [
                      formatDateTime(e.rateSentAt),
                      e.rateSentBy?.name,
                      e.rateSentChannel &&
                        t(`enq.channel_sent.${e.rateSentChannel}`, {
                          defaultValue: e.rateSentChannel,
                        }),
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                ]
              : []),
            ...(e.type === 'CONTRACT'
              ? [
                  {
                    key: 'cm',
                    label: t('enq.field.months'),
                    children: e.contractMonths ?? t('common.dash'),
                  },
                  {
                    key: 'cq',
                    label: t('enq.field.monthly_qty'),
                    children: e.contractMonthlyQty ?? t('common.dash'),
                  },
                  ...(e.contractStartOn
                    ? [
                        {
                          key: 'cs',
                          label: t('enq.field.start_on'),
                          children: dayjs(e.contractStartOn).format('DD-MMM-YYYY'),
                        },
                      ]
                    : []),
                ]
              : []),
            // confidential: the server removes the field for roles without client_rate, so absent = not shown
            ...(e.clientRatePaise !== undefined
              ? [
                  {
                    key: 'cr',
                    label: t('enq.field.client_rate'),
                    children: <RateCell paise={e.clientRatePaise} strong />,
                  },
                ]
              : []),
            ...(e.reason
              ? [
                  {
                    key: 'rs2',
                    label: t('enq.field.reason'),
                    children: reasonLabel({ ...e.reason, type: '', code: '' }),
                  },
                ]
              : []),
            ...(e.remarks
              ? [
                  {
                    key: 'rm',
                    label: t('enq.field.remarks'),
                    span: 'filled' as const,
                    children: e.remarks,
                  },
                ]
              : []),
            ...(e.internalRemarks
              ? [
                  {
                    key: 'ir',
                    label: t('enq.field.internal_remarks'),
                    span: 'filled' as const,
                    children: e.internalRemarks,
                  },
                ]
              : []),
          ]}
        />
      </Card>

      <Tabs
        items={[
          {
            key: 'lines',
            label: t('enq.tab.lines'),
            children: <LinesTab e={e} canTarget={canClientRate} />,
          },
          ...(canQuotes
            ? [
                {
                  key: 'quotes',
                  label: t('quotes.tab'),
                  children: <QuoteGridTab kind="enquiry" id={e.id} />,
                },
              ]
            : []),
          {
            key: 'recipients',
            label: t('enq.tab.recipients'),
            children: <RecipientsTab id={e.id} status={e.status} />,
          },
          {
            key: 'placements',
            label: t('enq.tab.placements', { count: e.placements.length }),
            children: <PlacementsTab e={e} />,
          },
          {
            key: 'attachments',
            label: t('enq.tab.attachments', { count: e.attachments?.length ?? 0 }),
            children: <AttachmentsTab enquiryId={e.id} items={e.attachments ?? []} />,
          },
          { key: 'timeline', label: t('enq.tab.timeline'), children: <TimelineTab id={e.id} /> },
        ]}
      />

      <ActionDialog
        open={dialog === 'pause'}
        title={t('enq.action.pause')}
        okText={t('enq.action.pause')}
        schema={z.object({ reasonCodeId: reasonId, remarks })}
        defaults={{ reasonCodeId: undefined, remarks: '' }}
        onClose={close}
        onConflict={conflict}
        onSubmit={async (v) => {
          await act.mutateAsync({ path: 'pause', body: v });
          done('enq.msg.paused');
        }}
      >
        {() => (
          <>
            <FormField
              name="reasonCodeId"
              label={t('enq.field.reason')}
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
            <FormField
              name="remarks"
              label={t('enq.field.remarks')}
              render={(f, _i, id) => (
                <Input.TextArea
                  id={id}
                  rows={2}
                  maxLength={300}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                />
              )}
            />
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'extend'}
        title={t('enq.action.extend')}
        okText={t('enq.action.extend')}
        schema={z.object({
          quoteDeadlineAt: z
            .string({ required_error: 'val.required' })
            .min(1, 'val.required')
            .refine(
              (v) => dayjs(v).isAfter(e.quoteDeadlineAt ?? dayjs()),
              'enq.val.deadline_after_current',
            ),
          reason: remarks,
        })}
        defaults={{ quoteDeadlineAt: undefined, reason: '' }}
        onClose={close}
        onConflict={conflict}
        onSubmit={async (v) => {
          const res = (await act.mutateAsync({
            path: 'extend-deadline',
            body: {
              quoteDeadlineAt: dayjs(v.quoteDeadlineAt).toISOString(),
              reason: v.reason || undefined,
            },
          })) as { approvalPending?: boolean };
          // beyond the limit the server raises an approval request instead of moving the deadline
          done(res?.approvalPending ? 'approvals.msg.requested' : 'enq.msg.extended');
        }}
        intro={
          e.quoteDeadlineAt ? (
            <Typography.Paragraph>
              {t('enq.extend.current', { at: formatDateTime(e.quoteDeadlineAt) })}
            </Typography.Paragraph>
          ) : undefined
        }
      >
        {() => (
          <>
            <FormField
              name="quoteDeadlineAt"
              label={t('enq.extend.new_deadline')}
              render={(f, invalid, id) => (
                <DateTimeInput id={id} value={f.value} onChange={f.onChange} invalid={invalid} />
              )}
            />
            <FormField
              name="reason"
              label={t('enq.field.reason')}
              render={(f, _i, id) => (
                <Input id={id} maxLength={300} value={f.value ?? ''} onChange={f.onChange} />
              )}
            />
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'rate_sent'}
        title={t('enq.action.rate_sent')}
        okText={t('common.button.save')}
        schema={z.object({
          channel: z.string().optional(),
          clientRate: z.number().nullable().optional(),
          note: remarks,
        })}
        defaults={{ channel: 'WHATSAPP', clientRate: null, note: '' }}
        onClose={close}
        onConflict={conflict}
        onSubmit={async (v) => {
          await act.mutateAsync({
            path: 'rate-sent',
            body: {
              channel: v.channel || undefined,
              note: v.note || undefined,
              clientRatePaise:
                canClientRate && v.clientRate ? Math.round(v.clientRate * 100) : undefined,
            },
          });
          done('enq.msg.rate_sent');
        }}
        intro={
          <Typography.Paragraph type="secondary">{t('enq.rate_sent.help')}</Typography.Paragraph>
        }
      >
        {() => (
          <>
            <FormField
              name="channel"
              label={t('enq.rate_sent.channel')}
              render={(f, _i, id) => (
                <Select
                  id={id}
                  value={f.value}
                  onChange={f.onChange}
                  options={['WHATSAPP', 'EMAIL', 'PHONE', 'IN_PERSON'].map((c) => ({
                    value: c,
                    label: t(`enq.channel_sent.${c}`),
                  }))}
                />
              )}
            />
            {canClientRate && (
              <FormField
                name="clientRate"
                label={t('enq.field.client_rate')}
                render={(f, invalid, id) => (
                  <UnitInputNumber
                    id={id}
                    min={1}
                    precision={0}
                    inputMode="numeric"
                    value={f.value as number | null}
                    onChange={(v) => f.onChange(v)}
                    status={invalid ? 'error' : undefined}
                    unit={t('enq.unit.rupees')}
                  />
                )}
              />
            )}
            <FormField
              name="note"
              label={t('enq.rate_sent.note')}
              render={(f, _i, id) => (
                <Input id={id} maxLength={300} value={f.value ?? ''} onChange={f.onChange} />
              )}
            />
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'close'}
        title={t('enq.action.close')}
        okText={t('enq.action.close')}
        schema={z
          .object({
            outcome: z.enum(['WON', 'LOST', 'NO_RESPONSE'], {
              required_error: 'val.select_required',
              invalid_type_error: 'val.select_required',
            }),
            reasonCodeId: z.string().optional(),
            remarks,
          })
          .superRefine((v, ctx) => {
            if (v.outcome !== 'WON' && !v.reasonCodeId)
              ctx.addIssue({
                code: 'custom',
                path: ['reasonCodeId'],
                message: 'val.select_required',
              });
          })}
        defaults={{
          outcome: closeOutcomes.length === 1 ? closeOutcomes[0] : undefined,
          reasonCodeId: undefined,
          remarks: '',
        }}
        onClose={close}
        onConflict={conflict}
        onSubmit={async (v) => {
          await act.mutateAsync({
            path: 'close',
            body: {
              outcome: v.outcome,
              reasonCodeId: v.outcome === 'WON' ? undefined : v.reasonCodeId,
              remarks: v.remarks || undefined,
            },
          });
          done('enq.msg.closed');
        }}
      >
        {(form) => (
          <>
            <FormField
              name="outcome"
              label={t('enq.close.outcome')}
              render={(f, _i, id) => (
                <Select
                  id={id}
                  value={f.value}
                  onChange={(v) => {
                    f.onChange(v);
                    form.setValue('reasonCodeId', undefined);
                  }}
                  options={closeOutcomes.map((o) => ({ value: o, label: t(`enq.outcome.${o}`) }))}
                  placeholder={t('enq.pick.outcome')}
                />
              )}
            />
            {form.watch('outcome') && form.watch('outcome') !== 'WON' && (
              <FormField
                name="reasonCodeId"
                label={t('enq.field.reason')}
                render={(f, invalid, id) => (
                  <ReasonSelect
                    type={form.watch('outcome') === 'LOST' ? 'LOST' : 'CLOSE'}
                    id={id}
                    value={f.value}
                    onChange={f.onChange}
                    invalid={invalid}
                  />
                )}
              />
            )}
            <FormField
              name="remarks"
              label={t('enq.field.remarks')}
              render={(f, _i, id) => (
                <Input.TextArea
                  id={id}
                  rows={2}
                  maxLength={300}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                />
              )}
            />
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'cancel'}
        title={t('enq.action.cancel')}
        okText={t('enq.action.cancel_confirm')}
        danger
        schema={z.object({ reasonCodeId: reasonId, remarks, confirm: z.boolean().optional() })}
        defaults={{ reasonCodeId: undefined, remarks: '', confirm: false }}
        onClose={close}
        onConflict={conflict}
        onSubmit={async (v) => {
          try {
            await act.mutateAsync({
              path: 'cancel',
              body: {
                reasonCodeId: v.reasonCodeId,
                remarks: v.remarks || undefined,
                confirm: v.confirm || undefined,
              },
            });
          } catch (err) {
            if (toAppError(err).code === 'CONFIRMATION_REQUIRED') setNeedsConfirm(true);
            throw err;
          }
          done('enq.msg.cancelled');
        }}
      >
        {() => (
          <>
            <FormField
              name="reasonCodeId"
              label={t('enq.field.reason')}
              render={(f, invalid, id) => (
                <ReasonSelect
                  type="CANCEL"
                  id={id}
                  value={f.value}
                  onChange={f.onChange}
                  invalid={invalid}
                />
              )}
            />
            <FormField
              name="remarks"
              label={t('enq.field.remarks')}
              render={(f, _i, id) => (
                <Input.TextArea
                  id={id}
                  rows={2}
                  maxLength={300}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                />
              )}
            />
            {needsConfirm && (
              <FormField
                name="confirm"
                label=""
                render={(f) => (
                  <Checkbox checked={!!f.value} onChange={(ev) => f.onChange(ev.target.checked)}>
                    {t('enq.cancel.confirm_selected')}
                  </Checkbox>
                )}
              />
            )}
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'reopen'}
        title={t('enq.action.reopen')}
        okText={t('enq.action.reopen')}
        schema={z.object({
          reason: z
            .string()
            .trim()
            .min(3, vmsg('val.min_length', { n: 3 }))
            .max(300, vmsg('val.max_length', { n: 300 })),
        })}
        defaults={{ reason: '' }}
        onClose={close}
        onConflict={conflict}
        onSubmit={async (v) => {
          await act.mutateAsync({ path: 'reopen', body: v });
          done('enq.msg.reopened');
        }}
        intro={<Typography.Paragraph type="secondary">{t('enq.reopen.help')}</Typography.Paragraph>}
      >
        {() => (
          <FormField
            name="reason"
            label={t('enq.field.reason')}
            render={(f, invalid, id) => (
              <Input.TextArea
                id={id}
                rows={2}
                maxLength={300}
                value={f.value ?? ''}
                onChange={f.onChange}
                status={invalid ? 'error' : undefined}
              />
            )}
          />
        )}
      </ActionDialog>

      <ConvertDialog
        open={dialog === 'convert'}
        e={e}
        onClose={close}
        onConflict={conflict}
        run={async (lines) => {
          const res = (await act.mutateAsync({ path: 'convert', body: { lines } })) as {
            placements: { id: string }[];
          };
          notify.success(t('enq.msg.converted', { count: res.placements.length }));
          if (res.placements.length === 1) navigate(`/placements/${res.placements[0]?.id}`);
        }}
      />
    </Space>
  );
}

// ------------------------------------------------------------------ convert to placement

const convertSchema = z
  .object({
    lines: z.array(
      z.object({
        enquiryLineId: z.string(),
        remaining: z.number(),
        qty: z.number().nullable().optional(),
        loadingAt: z.string().optional(),
      }),
    ),
  })
  .superRefine((v, ctx) => {
    let any = false;
    v.lines.forEach((l, i) => {
      const q = l.qty ?? 0;
      if (q > 0) any = true;
      if (!Number.isInteger(q) || q < 0)
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'qty'],
          message: vmsg('enq.val.qty', { max: l.remaining }),
        });
      else if (q > l.remaining)
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'qty'],
          message: vmsg('val.qty_exceeds_remaining', { remaining: l.remaining }),
        });
      if (l.loadingAt && dayjs(l.loadingAt).isBefore(dayjs()))
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'loadingAt'],
          message: 'enq.val.loading_past',
        });
    });
    if (!any) ctx.addIssue({ code: 'custom', path: ['lines'], message: 'enq.val.convert_none' });
  });

function ConvertDialog({
  open,
  e,
  onClose,
  onConflict,
  run,
}: {
  open: boolean;
  e: Enquiry;
  onClose: () => void;
  onConflict: () => void;
  run: (lines: { enquiryLineId: string; qty: number; loadingAt?: string }[]) => Promise<void>;
}) {
  const { t } = useTranslation();
  const openLines = e.enquiryLines.filter((l) => l.remainingQty > 0);
  return (
    <ActionDialog
      open={open}
      title={t('enq.action.convert')}
      okText={t('enq.convert.ok')}
      schema={convertSchema}
      defaults={{
        lines: openLines.map((l) => ({
          enquiryLineId: l.id,
          remaining: l.remainingQty,
          qty: l.remainingQty,
          loadingAt: undefined,
        })),
      }}
      onClose={onClose}
      onConflict={onConflict}
      onSubmit={(v) =>
        run(
          v.lines
            .filter((l) => (l.qty ?? 0) > 0)
            .map((l) => ({
              enquiryLineId: l.enquiryLineId,
              qty: l.qty as number,
              loadingAt: l.loadingAt ? dayjs(l.loadingAt).toISOString() : undefined,
            })),
        )
      }
      intro={<Typography.Paragraph type="secondary">{t('enq.convert.help')}</Typography.Paragraph>}
    >
      {(form) => (
        <>
          {openLines.map((l, i) => (
            <Card
              key={l.id}
              size="small"
              style={{ marginBottom: 8 }}
              title={`${l.route.origin.name} → ${l.route.destination.name} · ${l.vehicleType.name}`}
            >
              <Typography.Text type="secondary">
                {t('enq.convert.remaining', { remaining: l.remainingQty, total: l.qty })}
              </Typography.Text>
              <FormField
                name={`lines.${i}.qty`}
                label={t('enq.convert.qty')}
                render={(f, invalid, id) => (
                  <UnitInputNumber
                    id={id}
                    min={0}
                    max={l.remainingQty}
                    precision={0}
                    inputMode="numeric"
                    value={f.value as number | null}
                    onChange={(v) => f.onChange(v)}
                    status={invalid ? 'error' : undefined}
                    unit={t('enq.unit.vehicles')}
                  />
                )}
              />
              <FormField
                name={`lines.${i}.loadingAt`}
                label={t('enq.convert.loading_at')}
                extra={
                  l.loadingAt
                    ? t('enq.convert.default_loading', { at: formatDateTime(l.loadingAt) })
                    : undefined
                }
                render={(f, invalid, id) => (
                  <DateTimeInput
                    id={id}
                    value={f.value as string | undefined}
                    onChange={f.onChange}
                    invalid={invalid}
                  />
                )}
              />
            </Card>
          ))}
          {typeof form.formState.errors.lines?.message === 'string' && (
            <Typography.Text type="danger" role="alert">
              {t(form.formState.errors.lines.message)}
            </Typography.Text>
          )}
        </>
      )}
    </ActionDialog>
  );
}

// ------------------------------------------------------------------ tabs

function LinesTab({ e, canTarget }: { e: Enquiry; canTarget: boolean }) {
  const { t } = useTranslation();
  const showTarget = canTarget && e.enquiryLines.some((l) => l.targetRatePaise !== undefined);
  return (
    <Table<EnquiryLine>
      size="small"
      rowKey="id"
      pagination={false}
      dataSource={e.enquiryLines}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: t('enq.lines.none') }}
      columns={[
        { title: '#', dataIndex: 'lineNo', width: 48 },
        {
          title: t('enq.field.route'),
          render: (_v, l) => (
            <span>
              {l.route.origin.name} <SwapRightOutlined aria-hidden /> {l.route.destination.name}
            </span>
          ),
        },
        { title: t('enq.field.vehicle_type'), render: (_v, l) => l.vehicleType.name },
        {
          title: t('enq.field.vehicles'),
          render: (_v, l) => (
            <Space direction="vertical" size={0} style={{ minWidth: 120 }}>
              <span>{t('enq.lines.converted', { done: l.convertedQty, total: l.qty })}</span>
              <Progress
                percent={Math.round((l.convertedQty / Math.max(1, l.qty)) * 100)}
                showInfo={false}
                size="small"
                aria-label={t('enq.lines.converted', { done: l.convertedQty, total: l.qty })}
              />
            </Space>
          ),
        },
        {
          title: t('enq.field.loading_at'),
          render: (_v, l) => (l.loadingAt ? formatDateTime(l.loadingAt) : t('common.dash')),
        },
        { title: t('enq.field.material'), render: (_v, l) => l.material ?? t('common.dash') },
        ...(showTarget
          ? [
              {
                title: t('enq.field.target_rate'),
                align: 'right' as const,
                render: (_v: unknown, l: EnquiryLine) => (
                  <RateCell paise={l.targetRatePaise ?? null} />
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

function RecipientsTab({ id, status }: { id: string; status: string }) {
  const { t } = useTranslation();
  const query = useEnquiryRecipients(id);
  const draft = status === 'DRAFT' || status === 'SCHEDULED';
  return (
    <QueryState
      query={query}
      isEmpty={(d) => (d.preview ? false : d.data.length === 0)}
      empty={{ title: t('enq.recipients.none_sent') }}
    >
      {(d) =>
        d.preview ? (
          <Alert
            type="info"
            showIcon
            message={t('enq.recipients.not_sent_yet')}
            action={
              draft ? (
                <Link to={`/enquiries/${id}/post`}>
                  <Button size="small">{t('enq.action.review_post')}</Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <List<SentRecipient>
            dataSource={d.data}
            renderItem={(r) => (
              <List.Item key={r.id}>
                <Flex vertical gap={4}>
                  <Typography.Text strong>
                    {r.vendor?.firm ?? r.branch?.name ?? r.employee?.name}
                  </Typography.Text>
                  <Space wrap size={[4, 4]}>
                    {r.source && <SourceTag source={r.source} />}
                    <Tag>{t(`enq.kind.${r.kind}`)}</Tag>
                    <Typography.Text type="secondary">
                      {t(`enq.delivery.${r.deliveryStatus}`, {
                        defaultValue: humanize(r.deliveryStatus),
                      })}
                    </Typography.Text>
                  </Space>
                </Flex>
              </List.Item>
            )}
          />
        )
      }
    </QueryState>
  );
}

function PlacementsTab({ e }: { e: Enquiry }) {
  const { t } = useTranslation();
  if (e.placements.length === 0)
    return <Typography.Text type="secondary">{t('enq.placements.none')}</Typography.Text>;
  return (
    <List
      dataSource={e.placements}
      renderItem={(p) => (
        <List.Item key={p.id}>
          <Space wrap>
            <Link to={`/placements/${p.id}`}>{p.number}</Link>
            <StatusChip entity="placement" status={p.status.toLowerCase() as 'posted'} />
            <Typography.Text type="secondary">
              {t('enq.placements.qty', { count: p.qtyRequired })}
            </Typography.Text>
          </Space>
        </List.Item>
      )}
    />
  );
}

function TimelineTab({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = useEnquiryTimeline(id);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.data.length === 0}
      empty={{ title: t('enq.timeline.none') }}
    >
      {(d) => (
        <Timeline
          items={d.data.map((r: TimelineRow) => ({
            key: r.id,
            children: (
              <Flex vertical>
                <Typography.Text strong>
                  {t(`enq.timeline.${r.action}`, { defaultValue: humanize(r.action) })}
                </Typography.Text>
                <Typography.Text type="secondary">{formatDateTime(r.at)}</Typography.Text>
                {r.reason && <Typography.Text>{r.reason}</Typography.Text>}
              </Flex>
            ),
          }))}
        />
      )}
    </QueryState>
  );
}
