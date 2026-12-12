import { Card, Typography } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { FormField, vmsg } from '@/components/Form';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { formatDateTime } from '@/lib/dates';
import { ActionDialog } from './ActionDialog';
import type { Enquiry } from './api';
import { DateTimeInput } from './fields';
import { z } from 'zod';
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

export function ConvertDialog({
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
