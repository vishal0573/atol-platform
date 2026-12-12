import { Checkbox, Input, Typography } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField, vmsg } from '@/components/Form';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { DateTimeInput } from '@/features/enquiries/fields';
import { ReasonSelect } from '@/features/enquiries/pickers';
import { formatDateTime } from '@/lib/dates';
import { type Placement } from './api';

export type Dialog = 'complete' | 'fail' | 'cancel' | 'extend' | null;

const reasonId = z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required');
const remarks = z
  .string()
  .trim()
  .max(300, vmsg('val.max_length', { n: 300 }))
  .optional();

export function PlacementDialogs({
  p,
  dialog,
  close,
  conflict,
  act,
  needsConfirm,
  setNeedsConfirm,
}: {
  p: Placement;
  dialog: Dialog;
  close: () => void;
  conflict: () => void;
  act: { mutateAsync: (v: { path: string; body: object }) => Promise<unknown> };
  needsConfirm: boolean;
  setNeedsConfirm: (v: boolean) => void;
}) {
  const { t } = useTranslation();
  const q = p.quantities;
  const partial = q.confirmed < q.required;
  return (
    <>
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
    </>
  );
}
