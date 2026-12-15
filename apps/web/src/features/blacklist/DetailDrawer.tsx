import {
  Descriptions,
  Drawer,
  Flex,
  Input,
  Space,
  Timeline,
  Typography,
  Button,
  Alert,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { DateInput } from '@/features/enquiries/fields';
import { useBp } from '@/hooks/useBp';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useOptionLabel } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatDateTime } from '@/lib/dates';
import i18n from '@/i18n';
import {
  blKeys,
  entryStatusKey,
  useBlacklistEntry,
  type ApprovalRow,
  type BlacklistDetail,
} from './api';

type Act = 'approve' | 'reject' | 'request_reinstatement' | 'reinstate' | 'reject_reinstatement';

/** Endpoint per action; `note` is the mandatory text for the ones that refuse or ask. */
const PATH: Record<Act, string> = {
  approve: 'approve',
  reject: 'reject',
  request_reinstatement: 'request-reinstatement',
  reinstate: 'reinstate',
  reject_reinstatement: 'reinstate/reject',
};
const NOTE_REQUIRED: Act[] = ['reject', 'request_reinstatement', 'reject_reinstatement'];

export const decisionSchema = (required: boolean) =>
  z.object({
    note: required
      ? z
          .string()
          .trim()
          .min(1, 'val.required')
          .max(500, vmsg('val.max_length', { n: 500 }))
      : z
          .string()
          .trim()
          .max(500, vmsg('val.max_length', { n: 500 }))
          .optional(),
    reviewOn: z.string().optional(),
  });

const label = (r: { label: string; labelHi: string | null }) =>
  i18n.language === 'hi' && r.labelHi ? r.labelHi : r.label;

function ApprovalLine({ a }: { a: ApprovalRow }) {
  const { t } = useTranslation();
  return (
    <div data-testid="approval-item">
      <Space size={6} wrap>
        <Typography.Text strong>
          {t(`blacklist.approval.${a.type === 'BLACKLIST_LIFT' ? 'lift' : 'request'}`)}
        </Typography.Text>
        <StatusChip entity="approval_request" status={a.status.toLowerCase() as 'pending'} />
      </Space>
      <div>
        <Typography.Text type="secondary">
          {t('blacklist.approval.by', { name: a.requestedBy.name })} - {formatDateTime(a.createdAt)}
        </Typography.Text>
      </div>
      {a.reason && <div style={{ overflowWrap: 'anywhere' }}>{a.reason}</div>}
      {a.decidedAt && (
        <div>
          <Typography.Text type="secondary">
            {t(`blacklist.approval.decided.${a.status}`, {
              name: a.approver?.name ?? t('common.dash'),
            })}{' '}
            - {formatDateTime(a.decidedAt)}
          </Typography.Text>
          {a.decisionNote && <div style={{ overflowWrap: 'anywhere' }}>{a.decisionNote}</div>}
        </div>
      )}
    </div>
  );
}

function Body({ e }: { e: BlacklistDetail }) {
  const { t } = useTranslation();
  const kindLabel = useOptionLabel('BLACKLIST_KIND');
  const canRequest = usePermission('blacklist.request');
  const canApprove = usePermission('blacklist.approve');
  const [act, setAct] = useState<Act | null>(null);
  const run = useIdempotentMutation<{ path: string; body: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (await api.post(`/blacklist/${e.id}/${path}`, body, config)).data,
    invalidate: [blKeys.all as unknown as string[]],
  });
  const dash = t('common.dash');
  const buttons: { act: Act; danger?: boolean; primary?: boolean }[] = [
    ...(canApprove && e.status === 'REQUESTED'
      ? [
          { act: 'approve' as const, primary: true },
          { act: 'reject' as const, danger: true },
        ]
      : []),
    ...(canRequest && e.status === 'ACTIVE' ? [{ act: 'request_reinstatement' as const }] : []),
    ...(canApprove && e.status === 'REINSTATEMENT_REQUESTED'
      ? [
          { act: 'reinstate' as const, primary: true },
          { act: 'reject_reinstatement' as const, danger: true },
        ]
      : []),
  ];
  const required = act ? NOTE_REQUIRED.includes(act) : false;
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Flex gap={8} wrap align="center">
        <StatusChip entity="blacklist_entry" status={entryStatusKey(e) as 'requested'} />
        <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
          {e.entityLabel ?? dash}
        </Typography.Text>
      </Flex>
      <Descriptions
        size="small"
        column={1}
        items={[
          {
            key: 't',
            label: t('blacklist.field.entity_type'),
            children: t(`blacklist.entity.${e.entityType}`),
          },
          { key: 'k', label: t('blacklist.field.kind'), children: kindLabel(e.kind) },
          { key: 'r', label: t('blacklist.field.reason'), children: label(e.reason) },
          { key: 'f', label: t('blacklist.field.from'), children: formatDate(e.effectiveFrom) },
          {
            key: 'u',
            label: t('blacklist.field.until'),
            children: e.until ? formatDate(e.until) : dash,
          },
          {
            key: 'rv',
            label: t('blacklist.field.review_on'),
            children: e.reviewOn ? formatDate(e.reviewOn) : dash,
          },
          { key: 'by', label: t('blacklist.field.requested_by'), children: e.requestedBy.name },
          {
            key: 'ap',
            label: t('blacklist.field.approved_by'),
            children: e.approvedBy?.name ?? dash,
          },
          {
            key: 'rm',
            label: t('blacklist.field.remarks'),
            children: <span style={{ overflowWrap: 'anywhere' }}>{e.remarks ?? dash}</span>,
          },
        ]}
      />
      {e.status === 'REINSTATEMENT_REQUESTED' && (
        <Alert type="warning" showIcon message={t('blacklist.still_blocks')} />
      )}
      {buttons.length > 0 && (
        <Flex gap={8} wrap data-testid="entry-actions">
          {buttons.map((b) => (
            <Button
              key={b.act}
              type={b.primary ? 'primary' : 'default'}
              danger={b.danger}
              onClick={() => setAct(b.act)}
            >
              {t(`blacklist.action.${b.act}`)}
            </Button>
          ))}
        </Flex>
      )}
      <div>
        <Typography.Title level={5}>{t('blacklist.history')}</Typography.Title>
        {e.approvals.length === 0 ? (
          <Typography.Text type="secondary">{t('blacklist.history_empty')}</Typography.Text>
        ) : (
          <Timeline
            items={e.approvals.map((a) => ({ key: a.id, children: <ApprovalLine a={a} /> }))}
          />
        )}
      </div>
      <ActionDialog
        open={!!act}
        title={act ? t(`blacklist.action.${act}`) : ''}
        okText={act ? t(`blacklist.action.${act}`) : ''}
        danger={act === 'reject' || act === 'reject_reinstatement'}
        schema={decisionSchema(required)}
        defaults={{ note: '', reviewOn: undefined }}
        onClose={() => setAct(null)}
        onSubmit={async (v) => {
          if (!act) return;
          await run.mutateAsync({
            path: PATH[act],
            body:
              act === 'request_reinstatement'
                ? { reason: v.note }
                : {
                    ...(v.note ? { note: v.note } : {}),
                    ...(v.reviewOn && (act === 'approve' || act === 'reinstate')
                      ? { reviewOn: v.reviewOn }
                      : {}),
                  },
          });
          notify.success(t(`blacklist.toast.${act}`));
        }}
      >
        {() => (
          <>
            <FormField<{ note?: string }>
              name="note"
              label={t(required ? 'blacklist.note_required' : 'blacklist.note_optional')}
              render={(f, invalid, id) => (
                <Input.TextArea
                  id={id}
                  {...f}
                  value={f.value as string}
                  rows={3}
                  maxLength={500}
                  showCount
                  status={invalid ? 'error' : undefined}
                />
              )}
            />
            {(act === 'approve' || act === 'reinstate') && (
              <FormField<{ reviewOn?: string }>
                name="reviewOn"
                label={t('blacklist.field.review_on')}
                render={(f, invalid, id) => (
                  <DateInput
                    id={id}
                    value={f.value as string | undefined}
                    onChange={f.onChange}
                    onBlur={f.onBlur}
                    invalid={invalid}
                  />
                )}
              />
            )}
          </>
        )}
      </ActionDialog>
    </Space>
  );
}

/** W-BLK-01/03: one entry with its approval history and the actions the user may take. */
export function DetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const bp = useBp();
  const query = useBlacklistEntry(id);
  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      destroyOnHidden
      width={bp === 'xs' ? '100%' : 520}
      title={t('blacklist.detail.title')}
    >
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(e) => <Body e={e} />}
      </QueryState>
    </Drawer>
  );
}
