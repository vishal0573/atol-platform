import { Alert, Checkbox, Radio, Select, Input } from 'antd';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { formatInr, rupeesToPaise } from '@atol/shared';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { fieldErrorText } from '@/features/enquiries/formErrors';
import { toAppError } from '@/api/problem';
import i18n from '@/i18n';
import { DateInput } from '@/features/enquiries/fields';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { SendQuoteLinkButton } from '@/features/quotelinks/SendQuoteLinkButton';
import { quoteKeys, type QuoteGrid, type RequirementKind } from './api';

const MAX_RUPEES = 100_000_000;

const schema = z
  .object({
    vendorId: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
    enquiryLineId: z.string().optional(),
    source: z.enum(['PHONE', 'WA_REPLY']),
    rate: z
      .number({ required_error: 'val.required', invalid_type_error: 'val.required' })
      .min(1, vmsg('val.min', { min: 1 }))
      .max(MAX_RUPEES, vmsg('val.max', { max: MAX_RUPEES })),
    qty: z
      .number({ required_error: 'val.required', invalid_type_error: 'val.required' })
      .int('val.integer')
      .min(1, vmsg('val.min', { min: 1 }))
      .max(500, vmsg('val.max', { max: 500 })),
    availability: z.enum(['NOW', 'FROM_DATE', 'NOT_AVAILABLE']),
    availableAt: z.string().optional(),
    note: z
      .string()
      .trim()
      .max(200, vmsg('val.max_length', { n: 200 }))
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.availability === 'FROM_DATE' && !v.availableAt)
      ctx.addIssue({ code: 'custom', path: ['availableAt'], message: 'val.required' });
  });
type Values = z.input<typeof schema>;

/** API field names that differ from the form's. */
const FIELD_MAP: Record<string, string> = { ratePaise: 'rate', qtyAvailable: 'qty' };

interface Props {
  open: boolean;
  onClose: () => void;
  kind: RequirementKind;
  requirementId: string;
  grid: QuoteGrid;
  /** Vendor to enter for (from a "not heard from" row): rate field takes focus. */
  presetVendorId?: string;
}

/**
 * W-QUO-02: staff enter a phoned / WhatsApp rate for a vendor that was sent the requirement.
 * Keyboard path: vendor (autofocus) -> Tab -> rate -> Enter saves; "keep open" returns to the vendor for the next call.
 */
export function AssistedQuoteDrawer({ open, onClose, ...rest }: Props) {
  const { t } = useTranslation();
  return (
    <FormDrawer open={open} title={t('quotes.assisted.title')} onClose={onClose}>
      <AssistedForm onClose={onClose} {...rest} />
    </FormDrawer>
  );
}

function AssistedForm({ onClose, kind, requirementId, grid, presetVendorId }: Omit<Props, 'open'>) {
  const { t } = useTranslation();
  const [keepOpen, setKeepOpen] = useState(false);
  const [round, setRound] = useState(0);

  const vendors = useMemo(() => {
    const map = new Map<string, { id: string; firm: string; quoted: boolean }>();
    grid.noQuote.forEach((n) => map.set(n.vendor.id, { ...n.vendor, quoted: false }));
    grid.rows.forEach((r) => map.set(r.vendor.id, { ...r.vendor, quoted: true }));
    return [...map.values()].sort((a, b) => a.firm.localeCompare(b.firm));
  }, [grid]);

  const defaultQty = grid.lines.length === 1 ? (grid.lines[0]?.qty ?? 1) : 1;
  const defaults: Values = {
    vendorId: presetVendorId as string,
    enquiryLineId: grid.lines.length > 1 ? undefined : (grid.lines[0]?.lineId ?? undefined),
    source: 'PHONE',
    rate: undefined as unknown as number,
    qty: defaultQty,
    availability: 'NOW',
    availableAt: undefined,
    note: '',
  };
  const form = useZodForm(schema, defaults);
  const vendorId = form.watch('vendorId');
  const rate = form.watch('rate');
  const availability = form.watch('availability');
  const existing = grid.rows.find(
    (r) => r.vendor.id === vendorId && (r.status === 'SUBMITTED' || r.status === 'SELECTED'),
  );

  const save = useIdempotentMutation<object, unknown>({
    mutationFn: async (body, config) => (await api.post('/quotes/assisted', body, config)).data,
    invalidate: [quoteKeys.all as unknown as string[]],
  });

  const close = onClose;

  // The drawer traps focus while it animates open, so autoFocus does not stick: focus after it settles.
  // Preset vendor (from a row) -> rate; otherwise the vendor picker. Runs again for "keep open" rounds.
  useEffect(() => {
    // Never steal focus from a field the user is already typing in: that blurred the rate mid-entry,
    // reformatted it and sent the rest of the digits to the vendor search.
    const timer = setTimeout(() => {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active.matches('input, textarea, [contenteditable="true"]')
      )
        return;
      document.getElementById(presetVendorId && round === 0 ? 'rate' : 'vendorId')?.focus();
    }, 300);
    return () => clearTimeout(timer);
  }, [presetVendorId, round]);

  const onSubmit = async (v: z.output<typeof schema>) => {
    const body = {
      ...(kind === 'enquiry' ? { enquiryId: requirementId } : { placementId: requirementId }),
      ...(v.enquiryLineId ? { enquiryLineId: v.enquiryLineId } : {}),
      vendorId: v.vendorId,
      source: v.source,
      ratePaise: rupeesToPaise(v.rate),
      qtyAvailable: v.qty,
      availability: v.availability,
      ...(v.availability === 'FROM_DATE' && v.availableAt
        ? { availableAt: dayjs(v.availableAt).toISOString() }
        : {}),
      ...(v.note ? { note: v.note } : {}),
    };
    try {
      await save.mutateAsync(body);
    } catch (e) {
      const err = toAppError(e);
      if (err.status !== 422 || err.fieldErrors.length === 0) throw e;
      err.fieldErrors.forEach((fe, i) => {
        const key = `val.${fe.code.toLowerCase()}`;
        form.setError(
          (FIELD_MAP[fe.field] ?? fe.field) as keyof Values,
          {
            type: 'server',
            message: vmsg(i18n.exists(key) ? key : 'val.server_generic', fe.params),
          },
          { shouldFocus: i === 0 },
        );
      });
      // also in words, in case a field has no control on screen
      notify.error(err.fieldErrors.map((fe) => fieldErrorText(fe.code, fe.params)).join(' '));
      return;
    }
    const firm = vendors.find((x) => x.id === v.vendorId)?.firm ?? '';
    notify.success(t('quotes.assisted.saved', { vendor: firm }));
    if (keepOpen) {
      form.reset({ ...defaults, vendorId: undefined as unknown as string, source: v.source });
      setRound((n) => n + 1);
    } else {
      close();
    }
  };

  return (
    <>
      <Form
        key={round}
        form={form}
        onSubmit={onSubmit}
        name="assisted-quote"
        guardUnsaved={false}
        submitLabel={t('quotes.assisted.save')}
        submittingLabel={t('quotes.assisted.saving')}
        extra={
          <>
            <Checkbox
              style={{ alignSelf: 'center' }}
              checked={keepOpen}
              onChange={(e) => setKeepOpen(e.target.checked)}
            >
              {t('quotes.assisted.keep_open')}
            </Checkbox>
            <SendQuoteLinkButton
              vendorId={vendorId || undefined}
              vendorName={vendors.find((x) => x.id === vendorId)?.firm}
              {...(kind === 'enquiry'
                ? { enquiryId: requirementId }
                : { placementId: requirementId })}
            />
          </>
        }
      >
        {vendors.length === 0 && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message={t('quotes.assisted.no_recipients')}
          />
        )}
        <FormField<Values>
          name="vendorId"
          label={t('quotes.assisted.vendor')}
          extra={t('quotes.assisted.vendor_hint')}
          render={(f, invalid, id) => (
            <Select
              id={id}
              showSearch
              optionFilterProp="label"
              value={f.value || undefined}
              onChange={f.onChange}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              placeholder={t('quotes.assisted.vendor_placeholder')}
              options={vendors.map((x) => ({
                value: x.id,
                label: x.quoted ? `${x.firm} - ${t('quotes.assisted.quoted_already')}` : x.firm,
              }))}
              notFoundContent={t('quotes.assisted.no_recipients')}
              style={{ width: '100%' }}
            />
          )}
        />
        {existing && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            message={
              existing.totalPaise !== undefined
                ? t('quotes.assisted.revise_with_rate', {
                    rate: formatInr(existing.totalPaise, {
                      showPaise: existing.totalPaise % 100 !== 0,
                    }),
                  })
                : t('quotes.assisted.revise')
            }
          />
        )}
        {grid.lines.length > 1 && (
          <FormField<Values>
            name="enquiryLineId"
            label={t('quotes.assisted.line')}
            render={(f, invalid, id) => (
              <Select
                id={id}
                value={f.value || undefined}
                onChange={f.onChange}
                status={invalid ? 'error' : undefined}
                placeholder={t('quotes.assisted.line_placeholder')}
                options={grid.lines.map((l) => ({
                  value: l.lineId ?? '',
                  label: `#${l.lineNo} ${l.route} - ${l.vehicleType} x ${l.qty}`,
                }))}
                style={{ width: '100%' }}
              />
            )}
          />
        )}
        <FormField<Values>
          name="rate"
          label={t('quotes.assisted.rate')}
          extra={
            typeof rate === 'number' && rate > 0
              ? t('quotes.assisted.rate_echo', {
                  rate: formatInr(rupeesToPaise(rate), {
                    showPaise: rupeesToPaise(rate) % 100 !== 0,
                  }),
                })
              : t('quotes.assisted.rate_hint')
          }
          render={(f, invalid, id) => (
            <UnitInputNumber
              id={id}
              unit="₹"
              inputMode="decimal"
              controls={false}
              min={0}
              precision={2}
              value={f.value as number | null | undefined}
              onChange={(v) => f.onChange(v ?? undefined)}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
            />
          )}
        />
        <FormField<Values>
          name="qty"
          label={t('quotes.assisted.qty')}
          render={(f, invalid, id) => (
            <UnitInputNumber
              id={id}
              min={1}
              max={500}
              precision={0}
              value={f.value as number | null | undefined}
              onChange={(v) => f.onChange(v ?? undefined)}
              onBlur={f.onBlur}
              status={invalid ? 'error' : undefined}
              unit={t('quotes.assisted.vehicles')}
            />
          )}
        />
        <FormField<Values>
          name="source"
          label={t('quotes.assisted.source')}
          render={(f) => (
            <Radio.Group
              value={f.value}
              onChange={(e) => f.onChange(e.target.value)}
              optionType="button"
              options={[
                { value: 'PHONE', label: t('quotes.source.PHONE') },
                { value: 'WA_REPLY', label: t('quotes.source.WA_REPLY') },
              ]}
            />
          )}
        />
        <FormField<Values>
          name="availability"
          label={t('quotes.assisted.availability')}
          render={(f, invalid, id) => (
            <Select
              id={id}
              value={f.value}
              onChange={f.onChange}
              status={invalid ? 'error' : undefined}
              options={(['NOW', 'FROM_DATE', 'NOT_AVAILABLE'] as const).map((a) => ({
                value: a,
                label: t(`quotes.availability.${a}`),
              }))}
              style={{ width: '100%' }}
            />
          )}
        />
        {availability === 'FROM_DATE' && (
          <FormField<Values>
            name="availableAt"
            label={t('quotes.assisted.available_on')}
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
        <FormField<Values>
          name="note"
          label={t('quotes.assisted.note')}
          render={(f, invalid, id) => (
            <Input
              id={id}
              {...f}
              value={(f.value as string) ?? ''}
              maxLength={200}
              status={invalid ? 'error' : undefined}
              placeholder={t('quotes.assisted.note_placeholder')}
            />
          )}
        />
      </Form>
    </>
  );
}
