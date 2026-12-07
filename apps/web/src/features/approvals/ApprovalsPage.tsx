import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Input, Select, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { FormField, vmsg } from '@/components/Form';
import { RateCell } from '@/components/RateCell';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { formatDateTime } from '@/lib/dates';
import {
  APPROVAL_TYPES,
  approvalKeys,
  usePendingApprovals,
  type ApprovalType,
  type PendingApproval,
} from './api';

type Decision = { item: PendingApproval; kind: 'approve' | 'reject' };

/** W-APR-01: everything waiting for my decision in my scope, with Approve / Reject (reject reason mandatory where required). */
export default function ApprovalsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [type, setType] = useState<ApprovalType>();
  const [decision, setDecision] = useState<Decision | null>(null);
  const query = usePendingApprovals(page, type);

  const decide = useIdempotentMutation<{ path: string; note?: string }, unknown>({
    mutationFn: async ({ path, note }, config) =>
      (await api.post(path, note ? { note } : {}, config)).data,
    invalidate: [approvalKeys.all as unknown as string[]],
  });

  const needsReason = decision?.kind === 'reject' && decision.item.reasonRequiredOnReject;
  const schema = z.object({
    note: needsReason
      ? z
          .string({ required_error: 'val.required' })
          .trim()
          .min(5, vmsg('val.min_length', { n: 5 }))
          .max(300, vmsg('val.max_length', { n: 300 }))
      : z
          .string()
          .trim()
          .max(300, vmsg('val.max_length', { n: 300 }))
          .optional(),
  });

  const columns: AdminColumn<PendingApproval>[] = [
    {
      key: 'title',
      title: t('approvals.col.item'),
      card: 'title',
      render: (r) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{r.title}</Typography.Text>
          <Tag>{t(`approvals.type.${r.type.toLowerCase()}`)}</Tag>
        </Space>
      ),
    },
    {
      key: 'detail',
      title: t('approvals.col.detail'),
      render: (r) => <Detail item={r} />,
    },
    {
      key: 'by',
      title: t('approvals.col.requested_by'),
      priority: 2,
      render: (r) => (
        <Space direction="vertical" size={0}>
          <span>{r.requestedByName ?? t('common.dash')}</span>
          <Typography.Text type="secondary">{formatDateTime(r.requestedAt)}</Typography.Text>
        </Space>
      ),
    },
    {
      key: 'actions',
      title: t('approvals.col.actions'),
      card: 'actions',
      render: (r) => (
        <Space wrap>
          <Button
            type="primary"
            icon={<CheckOutlined />}
            onClick={() => setDecision({ item: r, kind: 'approve' })}
          >
            {t('approvals.action.approve')}
          </Button>
          <Button
            danger
            icon={<CloseOutlined />}
            onClick={() => setDecision({ item: r, kind: 'reject' })}
          >
            {t('approvals.action.reject')}
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <PageContainer
      title={t('approvals.title')}
      extra={[
        <Select
          key="type"
          allowClear
          style={{ minWidth: 220 }}
          placeholder={t('approvals.filter.type')}
          aria-label={t('approvals.filter.type')}
          value={type}
          onChange={(v) => {
            setType(v);
            setPage(1);
          }}
          options={APPROVAL_TYPES.map((v) => ({
            value: v,
            label: t(`approvals.type.${v.toLowerCase()}`),
          }))}
        />,
      ]}
    >
      <AdminTable
        query={query}
        columns={columns}
        rowKey={(r) => r.key}
        page={page}
        pageSize={25}
        onPageChange={(p) => setPage(p)}
        ariaLabel={t('approvals.title')}
        empty={{ title: t('approvals.empty.title') }}
      />
      <ActionDialog
        open={!!decision}
        title={
          decision
            ? t(
                decision.kind === 'approve'
                  ? 'approvals.dialog.approve'
                  : 'approvals.dialog.reject',
                {
                  title: decision.item.title,
                },
              )
            : ''
        }
        okText={t(
          decision?.kind === 'reject' ? 'approvals.action.reject' : 'approvals.action.approve',
        )}
        danger={decision?.kind === 'reject'}
        schema={schema}
        defaults={{ note: '' }}
        onClose={() => setDecision(null)}
        onSubmit={async (v) => {
          if (!decision) return;
          await decide.mutateAsync({
            path:
              decision.kind === 'approve' ? decision.item.approvePath : decision.item.rejectPath,
            note: v.note || undefined,
          });
          notify.success(
            t(decision.kind === 'approve' ? 'approvals.msg.approved' : 'approvals.msg.rejected'),
          );
        }}
      >
        {() => (
          <FormField
            name="note"
            label={t(needsReason ? 'approvals.field.reason_required' : 'approvals.field.reason')}
            render={(f, invalid, id) => (
              <Input.TextArea
                id={id}
                rows={3}
                maxLength={300}
                value={f.value ?? ''}
                onChange={f.onChange}
                status={invalid ? 'error' : undefined}
              />
            )}
          />
        )}
      </ActionDialog>
    </PageContainer>
  );
}

/** Type-specific facts: the new deadline for an extension, the variance and rates for a costlier pick. */
function Detail({ item }: { item: PendingApproval }) {
  const { t } = useTranslation();
  const d = item.detail;
  return (
    <Space direction="vertical" size={0}>
      {item.type === 'DEADLINE_EXTENSION' && d?.requestedDeadlineAt && (
        <Typography.Text>
          {t('approvals.detail.new_deadline', { at: formatDateTime(d.requestedDeadlineAt) })}
        </Typography.Text>
      )}
      {item.type === 'COSTLIER_SELECTION' && d?.variancePct !== undefined && (
        <Typography.Text>
          {t('approvals.detail.variance', { pct: d.variancePct })}
          {d.totalPaise !== undefined && (
            <>
              {' '}
              <RateCell paise={d.totalPaise} /> / <RateCell paise={d.lowestPaise} />
            </>
          )}
        </Typography.Text>
      )}
      {item.type === 'CHANGE_REQUEST' && <ChangeDiff item={item} />}
      {item.note && <Typography.Text type="secondary">{item.note}</Typography.Text>}
    </Space>
  );
}

const show = (v: unknown, empty: string): string =>
  v === undefined || v === null || v === ''
    ? empty
    : typeof v === 'object'
      ? JSON.stringify(v)
      : String(v);

/** What an administrative change would do: codes added / removed, or the old and new value of each setting. */
function ChangeDiff({ item }: { item: PendingApproval }) {
  const { t } = useTranslation();
  const d = item.detail;
  const empty = t('approvals.change.empty_value');
  return (
    <Space direction="vertical" size={4} style={{ maxWidth: 520 }}>
      <Typography.Text>
        {t(`approvals.change.kind.${d?.kind ?? ''}`, { defaultValue: d?.kind ?? '' })}
      </Typography.Text>
      {d?.stale && (
        <Alert
          type="warning"
          showIcon
          message={t(`approvals.change.stale.${d.stale}`, {
            defaultValue: t('approvals.change.stale.INVALID'),
          })}
        />
      )}
      {(d?.diff ?? []).map((e) =>
        e.field === 'added' || e.field === 'removed' ? (
          <Space key={e.field} size={4} wrap>
            <Typography.Text type="secondary">{t(`approvals.change.${e.field}`)}:</Typography.Text>
            {((e.field === 'added' ? e.after : e.before) as string[]).map((c) => (
              <Tag key={c} color={e.field === 'added' ? 'green' : 'red'}>
                {c}
              </Tag>
            ))}
          </Space>
        ) : (
          <Typography.Text key={e.field} style={{ overflowWrap: 'anywhere' }}>
            <code>{e.field}</code>: {show(e.before, empty)} {'->'}{' '}
            <strong>{show(e.after, empty)}</strong>
          </Typography.Text>
        ),
      )}
    </Space>
  );
}
