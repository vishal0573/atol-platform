import { CheckOutlined, CloseOutlined, UnlockOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Input, Select, Space, Tabs, Tag, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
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
import { useAuthStore } from '@/stores/authStore';
import { formatDate, formatDateTime } from '@/lib/dates';
import { ChangeDiff } from './ChangeDiff';
import { MyRequests } from './MyRequests';
import {
  APPROVAL_TYPES,
  approvalKeys,
  usePendingApprovals,
  type ApprovalType,
  type PendingApproval,
} from './api';

const releaseSchema = z.object({
  note: z
    .string({ required_error: 'val.required' })
    .trim()
    .min(5, vmsg('val.min_length', { n: 5 }))
    .max(300, vmsg('val.max_length', { n: 300 })),
});

type Decision = { item: PendingApproval; kind: 'approve' | 'reject' };

/** Everything waiting for my decision in my scope, with Approve / Reject (reject reason mandatory where required). */
function DecideTab() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [type, setType] = useState<ApprovalType>();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [releasing, setReleasing] = useState<PendingApproval | null>(null);
  const query = usePendingApprovals(page, type);
  const qc = useQueryClient();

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
          {r.detail?.stuck && (
            <Button icon={<UnlockOutlined />} onClick={() => setReleasing(r)}>
              {t('approvals.action.release')}
            </Button>
          )}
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
    <>
      <div style={{ marginBottom: 16 }}>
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
        />
      </div>
      {query.data?.meta?.truncated && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          data-testid="approvals-truncated"
          message={t('approvals.truncated', { n: query.data.meta.limit ?? 100 })}
        />
      )}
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
        open={!!releasing}
        title={releasing ? t('approvals.release.title', { title: releasing.title }) : ''}
        intro={t('approvals.release.intro')}
        okText={t('approvals.action.release')}
        schema={releaseSchema}
        defaults={{ note: '' }}
        onClose={() => setReleasing(null)}
        onSubmit={async (v) => {
          if (!releasing) return;
          await api.post(`/approvals/${releasing.entityId}/release-claim`, { reason: v.note });
          await qc.invalidateQueries({ queryKey: approvalKeys.all });
          notify.success(t('approvals.msg.released'));
        }}
      >
        {() => (
          <FormField
            name="note"
            label={t('approvals.field.reason_required')}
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
    </>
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
        <>
          <Tag data-testid="approvals-basis">
            {t(`approvals.detail.basis.${d.basis ?? 'CHEAPEST_QUOTE'}`)}
          </Tag>
          {d.basis !== 'LAST_PLACED' && (
            <Typography.Text>
              {t('approvals.detail.variance', { pct: d.variancePct })}
              {d.totalPaise !== undefined && d.lowestPaise !== undefined && (
                <>
                  {' '}
                  <RateCell paise={d.totalPaise} /> / <RateCell paise={d.lowestPaise} />
                </>
              )}
            </Typography.Text>
          )}
          {d.basis && d.basis !== 'CHEAPEST_QUOTE' && (
            <Typography.Text data-testid="approvals-last-placed">
              {t('approvals.detail.last_placed', {
                pct: d.lastPlacedVariancePct ?? d.variancePct,
                date: d.lastPlacedAt ? formatDate(d.lastPlacedAt) : '-',
              })}
              {d.totalPaise !== undefined && d.lastPlacedPaise !== undefined && (
                <>
                  {' '}
                  <RateCell paise={d.totalPaise} /> / <RateCell paise={d.lastPlacedPaise} />
                </>
              )}
            </Typography.Text>
          )}
        </>
      )}
      {item.type === 'CHANGE_REQUEST' && <ChangeDiff detail={d} />}
      {d?.stuck && d.claimedSince && (
        <Tag color="warning" data-testid="approvals-stuck">
          {t('approvals.detail.stuck', { at: formatDateTime(d.claimedSince) })}
        </Tag>
      )}
      {item.note && <Typography.Text type="secondary">{item.note}</Typography.Text>}
    </Space>
  );
}

/**
 * W-APR-01: what waits for my decision (only for people who may decide something) and my own requests with their outcome
 * (an MD / Director sees their change requests and whether they were applied, rejected or are still waiting).
 */
export default function ApprovalsPage() {
  const { t } = useTranslation();
  const canDecide = useAuthStore((s) => s.me?.canDecideApprovals);
  // `undefined` = /me did not say (older server): show the decision tab, the server refuses with 403 if not allowed
  const decide = canDecide !== false;
  const items = [
    ...(decide
      ? [{ key: 'decide', label: t('approvals.tab.decide'), children: <DecideTab /> }]
      : []),
    { key: 'mine', label: t('approvals.tab.mine'), children: <MyRequests /> },
  ];
  return (
    <PageContainer title={t(decide ? 'approvals.title' : 'approvals.title_mine')}>
      <Tabs items={items} destroyOnHidden />
    </PageContainer>
  );
}
