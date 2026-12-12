import { Checkbox, Input, Select, Typography } from 'antd';
import dayjs from 'dayjs';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField, vmsg } from '@/components/Form';
import { MoneyInput } from '@/components/MoneyInput';
import { formatDateTime } from '@/lib/dates';
import { ActionDialog } from './ActionDialog';
import { ConvertDialog } from './ConvertDialog';
import { DateTimeInput } from './fields';
import { ReasonSelect } from './pickers';
import type { EnquiryDetailCtl } from './useEnquiryDetail';

const reasonId = z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required');
const remarks = z
  .string()
  .trim()
  .max(300, vmsg('val.max_length', { n: 300 }))
  .optional();

/** All lifecycle dialogs of the enquiry record; `c.dialog` says which one is open. */
export function EnquiryDialogs({ c }: { c: EnquiryDetailCtl }) {
  const {
    e,
    t,
    navigate,
    dialog,
    needsConfirm,
    setNeedsConfirm,
    canClientRate,
    act,
    closeOutcomes,
    close,
    conflict,
    done,
  } = c;
  return (
    <>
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
                  <MoneyInput
                    id={id}
                    min={1}
                    precision={0}
                    value={f.value as number | null}
                    onChange={(v) => f.onChange(v)}
                    status={invalid ? 'error' : undefined}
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
    </>
  );
}
