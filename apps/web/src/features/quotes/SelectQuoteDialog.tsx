import { Alert, Descriptions, Input, InputNumber } from 'antd';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, vmsg } from '@/components/Form';
import { RateCell } from '@/components/RateCell';
import { fullInr } from '@/lib/money';
import { formatDate } from '@/lib/dates';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { demandKeys } from '@/features/enquiries/api';
import { ReasonSelect } from '@/features/enquiries/pickers';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { quoteKeys, type QuoteRow, type RequirementKind } from './api';
import { VarianceTag } from './ui';

interface Props {
  open: boolean;
  row: QuoteRow | null;
  kind: RequirementKind;
  canSeeRates: boolean;
  onClose: () => void;
}

/** W-QUO-04: confirm one quote. A late quote cannot be selected without a LATE_QUOTE reason. */
export function SelectQuoteDialog({ open, row, kind, canSeeRates, onClose }: Props) {
  const { t } = useTranslation();
  const late = !!row?.isLate;
  const maxQty = row?.qtyAvailable ?? 1;
  const needsQty = kind === 'placement';
  const lp = canSeeRates ? row?.lastPlaced : null;
  const aboveLast = !!lp?.needsReason && (lp.deltaPaise ?? 0) > 0;

  const schema = z
    .object({
      qty: z
        .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
        .int('val.integer')
        .min(1, vmsg('val.min', { min: 1 }))
        .max(maxQty, vmsg('val.max', { max: maxQty }))
        .optional(),
      reasonCodeId: z.string().optional(),
      remarks: z
        .string()
        .trim()
        .max(300, vmsg('val.max_length', { n: 300 }))
        .optional(),
    })
    .superRefine((v, ctx) => {
      if (aboveLast && (v.remarks ?? '').trim().length < 5)
        ctx.addIssue({
          code: 'custom',
          path: ['remarks'],
          message: vmsg('val.min_length', { n: 5 }),
        });
      if (late && !v.reasonCodeId)
        ctx.addIssue({ code: 'custom', path: ['reasonCodeId'], message: 'val.select_required' });
    });

  const select = useIdempotentMutation<{ id: string; body: object }, unknown>({
    mutationFn: async ({ id, body }, config) =>
      (await api.post(`/quotes/${id}/select`, body, config)).data,
    invalidate: [
      quoteKeys.all as unknown as string[],
      demandKeys.placements as unknown as string[],
      demandKeys.enquiries as unknown as string[],
    ],
  });

  return (
    <ActionDialog
      open={open && !!row}
      title={t('quotes.select.title')}
      okText={t('quotes.select.confirm')}
      schema={schema}
      defaults={{
        qty: needsQty ? Math.min(1, maxQty) : undefined,
        reasonCodeId: undefined,
        remarks: '',
      }}
      onClose={onClose}
      onSubmit={async (v) => {
        if (!row) return;
        const res = (await select.mutateAsync({
          id: row.id,
          body: {
            ...(needsQty && v.qty ? { qty: v.qty } : {}),
            ...(late && v.reasonCodeId ? { reasonCodeId: v.reasonCodeId } : {}),
            ...(v.remarks ? { remarks: v.remarks } : {}),
          },
        })) as { approvalPending?: boolean };
        // a costlier pick above the configured variance waits for a manager (US-M06-10 AC3)
        notify.success(
          res?.approvalPending
            ? t('approvals.msg.requested')
            : t('quotes.select.done', { vendor: row.vendor.firm }),
        );
      }}
      intro={
        row && (
          <Descriptions
            size="small"
            column={1}
            style={{ marginBottom: 12 }}
            items={[
              { key: 'v', label: t('quotes.col.vendor'), children: row.vendor.firm },
              ...(canSeeRates && row.totalPaise !== undefined
                ? [
                    {
                      key: 'r',
                      label: t('quotes.col.rate'),
                      children: <RateCell paise={row.totalPaise} strong />,
                    },
                    {
                      key: 'var',
                      label: t('quotes.col.variance'),
                      children: <VarianceTag variance={row.variance} />,
                    },
                  ]
                : []),
              {
                key: 'q',
                label: t('quotes.col.qty'),
                children: row.qtyAvailable,
              },
            ]}
          />
        )
      }
    >
      {() => (
        <>
          {late && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message={t('quotes.select.late_notice')}
            />
          )}
          {aboveLast && lp && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              data-testid="select-above-last"
              message={t('quotes.select.above_last', {
                last: fullInr(lp.ratePaise),
                date: formatDate(lp.placedAt),
                diff: fullInr(lp.deltaPaise ?? 0),
                pct: lp.variancePct,
              })}
            />
          )}
          {needsQty && (
            <FormField<{ qty?: number }>
              name="qty"
              label={t('quotes.select.qty', { max: maxQty })}
              render={(f, invalid, id) => (
                <InputNumber
                  id={id}
                  min={1}
                  max={maxQty}
                  precision={0}
                  value={f.value}
                  onChange={(v) => f.onChange(v ?? undefined)}
                  onBlur={f.onBlur}
                  status={invalid ? 'error' : undefined}
                  style={{ width: '100%' }}
                />
              )}
            />
          )}
          <FormField<{ remarks?: string }>
            name="remarks"
            label={t(aboveLast ? 'quotes.select.remarks_required' : 'quotes.select.remarks')}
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
          {late && (
            <FormField<{ reasonCodeId?: string }>
              name="reasonCodeId"
              label={t('quotes.select.late_reason')}
              render={(f, invalid, id) => (
                <ReasonSelect
                  type="LATE_QUOTE"
                  id={id}
                  value={f.value}
                  onChange={f.onChange}
                  invalid={invalid}
                />
              )}
            />
          )}
        </>
      )}
    </ActionDialog>
  );
}
