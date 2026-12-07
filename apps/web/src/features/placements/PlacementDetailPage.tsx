import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  FieldTimeOutlined,
  StopOutlined,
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
  Space,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { RateCell } from '@/components/RateCell';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { POLL_MS, demandKeys, ifMatch } from '@/features/enquiries/api';
import { DateTimeInput } from '@/features/enquiries/fields';
import { useRequirementLive } from '@/features/enquiries/live';
import { ReasonSelect, reasonLabel } from '@/features/enquiries/pickers';
import { SourceTag } from '@/features/enquiries/SourceTag';
import { RequestFeedbackButton } from '@/features/feedback/RequestFeedbackButton';
import { PriorityTag, humanize } from '@/features/enquiries/shared';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { QuoteGridTab } from '@/features/quotes/QuoteGrid';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import { AllocationLines } from './AllocationLines';
import { usePlacement, usePlacementRecipients, usePlacementTimeline, type Placement } from './api';
import { PlacementStatusChip } from './shared';

type Dialog = 'complete' | 'fail' | 'cancel' | 'extend' | null;

const reasonId = z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required');
const remarks = z
  .string()
  .trim()
  .max(300, vmsg('val.max_length', { n: 300 }))
  .optional();

/** W-PLC-03: live placement with quantities, allocation lines, outcome actions and timeline. */
export default function PlacementDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { connected } = useRequirementLive();
  const query = usePlacement(id, connected ? false : POLL_MS);
  return (
    <PageContainer
      title={query.data?.number ?? t('plc.detail.title')}
      extra={query.data ? <RecordHistoryButton entity="Placement" id={query.data.id} /> : undefined}
      breadcrumb={{
        items: [
          { title: <Link to="/placements">{t('plc.list.title')}</Link> },
          { title: query.data?.number ?? '' },
        ],
      }}
    >
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(p) => <Detail p={p} refetch={() => void query.refetch()} />}
      </QueryState>
    </PageContainer>
  );
}

/** Required / confirmed / selected / pending as a bar with numbers (never colour alone). */
export function QuantityBar({ p }: { p: Placement }) {
  const { t } = useTranslation();
  const q = p.quantities;
  const total = Math.max(1, q.required);
  const fill = {
    confirmed: statusColours.green.solid,
    selected: statusColours.amber.solid,
    pending: statusColours.grey.tint,
  };
  const seg = (n: number, cls: keyof typeof fill) =>
    n > 0 ? <div style={{ width: `${(n / total) * 100}%`, background: fill[cls] }} /> : null;
  const dot = (cls: keyof typeof fill) => (
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        width: 10,
        height: 10,
        borderRadius: 2,
        background: fill[cls],
        border: `1px solid ${statusColours.grey.solid}`,
      }}
    />
  );
  return (
    <div data-testid="quantity-bar">
      <div
        style={{
          display: 'flex',
          height: 14,
          borderRadius: 7,
          overflow: 'hidden',
          border: `1px solid ${statusColours.grey.solid}`,
        }}
        role="img"
        aria-label={t('plc.qty.aria', {
          confirmed: q.confirmed,
          selected: q.selected,
          pending: q.pending,
          required: q.required,
        })}
      >
        {seg(q.confirmed, 'confirmed')}
        {seg(q.selected, 'selected')}
        {seg(q.pending, 'pending')}
      </div>
      <Space size="large" wrap style={{ marginTop: 8 }}>
        <span>
          <strong>{q.required}</strong> {t('plc.qty.required')}
        </span>
        <span>
          {dot('confirmed')} <strong>{q.confirmed}</strong> {t('plc.qty.confirmed')}
        </span>
        <span>
          {dot('selected')} <strong>{q.selected}</strong> {t('plc.qty.selected')}
        </span>
        <span>
          {dot('pending')} <strong>{q.pending}</strong> {t('plc.qty.pending')}
        </span>
      </Space>
    </div>
  );
}

function Detail({ p, refetch }: { p: Placement; refetch: () => void }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const canConfirm = usePermission('placements.confirm');
  const canFail = usePermission('placements.fail');
  const canCreate = usePermission('placements.create');
  const canQuotes = usePermission('quotes.view_all');
  const has = (a: string) => p.actions.includes(a);
  const q = p.quantities;

  const act = useIdempotentMutation<{ path: string; body: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (
        await api.post(
          `/placements/${p.id}/${path}`,
          { version: p.version, ...body },
          ifMatch(p.version, config),
        )
      ).data,
    invalidate: [demandKeys.placements as unknown as string[]],
  });
  const close = () => setDialog(null);
  const conflict = () => {
    close();
    refetch();
  };
  const partial = q.confirmed < q.required;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {p.overdue && <Alert type="error" showIcon message={t('plc.detail.overdue')} />}
      <Card size="small">
        <Flex justify="space-between" wrap gap={8} align="start">
          <Space wrap>
            <PlacementStatusChip p={p} />
            <PriorityTag priority={p.priority} />
            {p.enquiry && (
              <Tag>
                <Link to={`/enquiries/${p.enquiry.id}`}>{p.enquiry.number}</Link>
              </Tag>
            )}
          </Space>
          <Space
            wrap
            data-testid="placement-actions"
            role="group"
            aria-label={t('enq.detail.actions')}
          >
            <RequestFeedbackButton
              placementId={p.id}
              placementNumber={p.number}
              status={p.status}
            />
            {canConfirm && has('complete') && (
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                disabled={act.isPending || q.confirmed === 0}
                onClick={() => setDialog('complete')}
              >
                {t('plc.action.complete')}
              </Button>
            )}
            {canCreate && has('derive') && (
              <Button icon={<FieldTimeOutlined />} onClick={() => setDialog('extend')}>
                {t('plc.action.extend')}
              </Button>
            )}
            {canFail && has('fail') && (
              <Button danger icon={<CloseCircleOutlined />} onClick={() => setDialog('fail')}>
                {t('plc.action.fail')}
              </Button>
            )}
            {canFail && has('cancel') && (
              <Button
                danger
                icon={<StopOutlined />}
                onClick={() => {
                  setNeedsConfirm(false);
                  setDialog('cancel');
                }}
              >
                {t('plc.action.cancel')}
              </Button>
            )}
          </Space>
        </Flex>
        <div style={{ margin: '16px 0' }}>
          <QuantityBar p={p} />
        </div>
        <Descriptions
          size="small"
          column={{ xs: 1, md: 2, xl: 3 }}
          items={[
            { key: 'c', label: t('enq.field.client'), children: p.client.name },
            {
              key: 'r',
              label: t('enq.field.route'),
              children: `${p.route.origin.name} → ${p.route.destination.name}`,
            },
            { key: 'v', label: t('enq.field.vehicle_type'), children: p.vehicleType.name },
            { key: 'l', label: t('plc.field.reporting'), children: formatDateTime(p.loadingAt) },
            {
              key: 'lp',
              label: t('plc.field.loading_point'),
              children: p.loadingPoint ?? t('common.dash'),
            },
            {
              key: 'up',
              label: t('plc.field.unloading_point'),
              children: p.unloadingPoint ?? t('common.dash'),
            },
            {
              key: 'qd',
              label: t('plc.field.quote_deadline'),
              children: p.quoteDeadlineAt ? formatDateTime(p.quoteDeadlineAt) : t('common.dash'),
            },
            { key: 'd', label: t('plc.field.deadline'), children: formatDateTime(p.deadlineAt) },
            { key: 'b', label: t('enq.field.branch'), children: p.branch.name },
            { key: 'o', label: t('enq.field.owner'), children: p.owner.name },
            // confidential: absent when the server removed it
            ...(p.clientRatePaise !== undefined
              ? [
                  {
                    key: 'cr',
                    label: t('enq.field.client_rate'),
                    children: <RateCell paise={p.clientRatePaise} strong />,
                  },
                ]
              : []),
            ...(p.reason
              ? [
                  {
                    key: 'rs',
                    label: t('enq.field.reason'),
                    children: reasonLabel({ ...p.reason, code: '' }),
                  },
                ]
              : []),
            ...(p.remarks
              ? [
                  {
                    key: 'rm',
                    label: t('enq.field.remarks'),
                    span: 'filled' as const,
                    children: p.remarks,
                  },
                ]
              : []),
          ]}
        />
      </Card>

      <AllocationLines p={p} refetch={refetch} />

      <Tabs
        items={[
          ...(canQuotes
            ? [
                {
                  key: 'quotes',
                  label: t('quotes.tab'),
                  children: <QuoteGridTab kind="placement" id={p.id} />,
                },
              ]
            : []),
          {
            key: 'recipients',
            label: t('enq.tab.recipients'),
            children: <RecipientsTab id={p.id} />,
          },
          { key: 'timeline', label: t('enq.tab.timeline'), children: <TimelineTab id={p.id} /> },
        ]}
      />

      <ActionDialog
        open={dialog === 'complete'}
        title={t('plc.action.complete')}
        okText={t('plc.action.complete')}
        schema={z.object({ reasonCodeId: z.string().optional(), remarks }).superRefine((v, ctx) => {
          if (partial && !v.reasonCodeId)
            ctx.addIssue({
              code: 'custom',
              path: ['reasonCodeId'],
              message: 'val.select_required',
            });
        })}
        defaults={{ reasonCodeId: undefined, remarks: '' }}
        onClose={close}
        onConflict={conflict}
        intro={
          <Typography.Paragraph>
            {partial
              ? t('plc.complete.partial', { confirmed: q.confirmed, required: q.required })
              : t('plc.complete.full')}
          </Typography.Paragraph>
        }
        onSubmit={async (v) => {
          await act.mutateAsync({
            path: 'complete',
            body: { reasonCodeId: v.reasonCodeId || undefined, remarks: v.remarks || undefined },
          });
          notify.success(t('plc.msg.completed'));
        }}
      >
        {() => (
          <>
            {partial && (
              <FormField
                name="reasonCodeId"
                label={t('enq.field.reason')}
                render={(f, invalid, id) => (
                  <ReasonSelect
                    type={['CLOSE', 'FAIL']}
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
        open={dialog === 'fail'}
        title={t('plc.action.fail')}
        okText={t('plc.action.fail')}
        danger
        schema={z.object({ reasonCodeId: reasonId, remarks })}
        defaults={{ reasonCodeId: undefined, remarks: '' }}
        onClose={close}
        onConflict={conflict}
        intro={<Typography.Paragraph type="secondary">{t('plc.fail.help')}</Typography.Paragraph>}
        onSubmit={async (v) => {
          await act.mutateAsync({
            path: 'fail',
            body: { reasonCodeId: v.reasonCodeId, remarks: v.remarks || undefined },
          });
          notify.success(t('plc.msg.failed'));
        }}
      >
        {() => (
          <>
            <FormField
              name="reasonCodeId"
              label={t('enq.field.reason')}
              render={(f, invalid, id) => (
                <ReasonSelect
                  type="FAIL"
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
        open={dialog === 'cancel'}
        title={t('plc.action.cancel')}
        okText={t('plc.action.cancel_confirm')}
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
          } catch (e) {
            if (toAppError(e).code === 'CONFIRMATION_REQUIRED') setNeedsConfirm(true);
            throw e;
          }
          notify.success(t('plc.msg.cancelled'));
        }}
      >
        {() => (
          <>
            <FormField
              name="reasonCodeId"
              label={t('enq.field.reason')}
              render={(f, invalid, id) => (
                <ReasonSelect
                  type={['CANCEL', 'LOST']}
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
            {(needsConfirm || q.confirmed > 0) && (
              <FormField
                name="confirm"
                label=""
                render={(f) => (
                  <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
                    {t('plc.cancel.confirm_vehicles', { count: q.confirmed })}
                  </Checkbox>
                )}
              />
            )}
          </>
        )}
      </ActionDialog>

      <ActionDialog
        open={dialog === 'extend'}
        title={t('plc.action.extend')}
        okText={t('plc.action.extend')}
        schema={z.object({
          deadlineAt: z
            .string({ required_error: 'val.required' })
            .min(1, 'val.required')
            .refine((v) => dayjs(v).isAfter(dayjs()), 'enq.val.deadline_past'),
          reason: z
            .string()
            .trim()
            .min(3, vmsg('val.min_length', { n: 3 }))
            .max(300, vmsg('val.max_length', { n: 300 })),
        })}
        defaults={{ deadlineAt: undefined, reason: '' }}
        onClose={close}
        onConflict={conflict}
        intro={
          <Typography.Paragraph>
            {t('plc.extend.current', { at: formatDateTime(p.deadlineAt) })}
          </Typography.Paragraph>
        }
        onSubmit={async (v) => {
          const res = (await act.mutateAsync({
            path: 'extend-deadline',
            body: { deadlineAt: dayjs(v.deadlineAt).toISOString(), reason: v.reason },
          })) as { approvalPending?: boolean };
          // beyond the limit the server raises an approval request instead of moving the deadline
          notify.success(t(res?.approvalPending ? 'approvals.msg.requested' : 'plc.msg.extended'));
        }}
      >
        {() => (
          <>
            <FormField
              name="deadlineAt"
              label={t('plc.extend.new')}
              render={(f, invalid, id) => (
                <DateTimeInput id={id} value={f.value} onChange={f.onChange} invalid={invalid} />
              )}
            />
            <FormField
              name="reason"
              label={t('enq.field.reason')}
              render={(f, invalid, id) => (
                <Input
                  id={id}
                  maxLength={300}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                  status={invalid ? 'error' : undefined}
                />
              )}
            />
          </>
        )}
      </ActionDialog>
    </Space>
  );
}

function RecipientsTab({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = usePlacementRecipients(id);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => (d.preview ? false : d.data.length === 0)}
      empty={{ title: t('enq.recipients.none_sent') }}
    >
      {(d) =>
        d.preview ? (
          <Alert type="info" showIcon message={t('enq.recipients.not_sent_yet')} />
        ) : (
          <List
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

function TimelineTab({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = usePlacementTimeline(id);
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.data.length === 0}
      empty={{ title: t('enq.timeline.none') }}
    >
      {(d) => (
        <Timeline
          items={d.data.map((r) => ({
            key: r.id,
            children: (
              <Flex vertical>
                <Typography.Text strong>
                  {r.entity === 'PlacementAllocation' ? `${t('plc.timeline.line')}: ` : ''}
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
