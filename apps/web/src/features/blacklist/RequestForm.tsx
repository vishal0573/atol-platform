import { Alert, Button, Input, Radio, Select } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useQuery } from '@tanstack/react-query';
import { toAppError } from '@/api/problem';
import { DateInput } from '@/features/enquiries/fields';
import { fieldErrorText } from '@/features/enquiries/formErrors';
import { ReasonSelect } from '@/features/enquiries/pickers';
import { fetchPage } from '@/features/masters/api';
import { VendorSelect } from '@/features/supply/ui';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import i18n from '@/i18n';
import { MAX_SUSPENSION_DAYS, REQUEST_ENTITY_TYPES, blKeys, type EntityType } from './api';

export const requestSchema = z
  .object({
    entityType: z.enum(REQUEST_ENTITY_TYPES),
    entityId: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
    kind: z.enum(['BLACKLIST', 'SUSPENSION']),
    reasonCodeId: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
    remarks: z
      .string()
      .trim()
      .min(1, 'val.required')
      .max(2000, vmsg('val.max_length', { n: 2000 })),
    until: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'SUSPENSION' && !v.until) {
      ctx.addIssue({ code: 'custom', path: ['until'], message: 'val.required' });
      return;
    }
    if (!v.until) return;
    const d = dayjs(v.until).endOf('day');
    if (!d.isAfter(dayjs()))
      ctx.addIssue({ code: 'custom', path: ['until'], message: 'val.deadline_in_past' });
    else if (v.kind === 'SUSPENSION' && d.diff(dayjs(), 'day', true) > MAX_SUSPENSION_DAYS)
      ctx.addIssue({
        code: 'custom',
        path: ['until'],
        message: vmsg('blacklist.val.until_max', { n: MAX_SUSPENSION_DAYS }),
      });
  });
type Values = z.input<typeof requestSchema>;

interface Option {
  value: string;
  label: string;
}

/** Vehicle or driver search (GET /vehicles?q=, /drivers?q=). Vendors use the shared VendorSelect. */
function EntitySearch({
  type,
  value,
  onChange,
  id,
  invalid,
}: {
  type: 'VEHICLE' | 'DRIVER';
  value?: string;
  onChange: (v: string | undefined) => void;
  id: string;
  invalid: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 300);
  const res = useQuery({
    queryKey: ['blacklist', 'entity-options', type, q],
    meta: { silent: true },
    staleTime: 30_000,
    queryFn: async (): Promise<Option[]> => {
      if (type === 'VEHICLE') {
        const p = await fetchPage<{ id: string; regNo: string; vehicleType: { name: string } }>(
          '/vehicles',
          { q, pageSize: 20 },
        );
        return p.data.map((v) => ({ value: v.id, label: `${v.regNo} (${v.vehicleType.name})` }));
      }
      const p = await fetchPage<{ id: string; name: string; mobile: string }>('/drivers', {
        q,
        pageSize: 20,
      });
      return p.data.map((d) => ({ value: d.id, label: `${d.name} (${d.mobile})` }));
    },
  });
  return (
    <Select
      id={id}
      showSearch
      allowClear
      filterOption={false}
      value={value || undefined}
      onChange={(v) => onChange(v as string | undefined)}
      onSearch={setText}
      loading={res.isFetching}
      options={res.data ?? []}
      status={invalid ? 'error' : undefined}
      placeholder={t(`blacklist.pick.${type}`)}
      notFoundContent={res.isError ? t('state.error.generic') : t('blacklist.pick.none')}
      style={{ width: '100%' }}
    />
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pre-selected entity (opened from a vendor, vehicle or driver screen). */
  preset?: { entityType: EntityType; entityId: string; label?: string };
  onCreated?: (id: string) => void;
}

/** W-BLK-02: raise a blacklist or suspension request. It waits for approval; nothing blocks until then. */
export function RequestDrawer({ open, onClose, preset, onCreated }: Props) {
  const { t } = useTranslation();
  return (
    <FormDrawer open={open} title={t('blacklist.request.title')} onClose={onClose}>
      <RequestForm onClose={onClose} preset={preset} onCreated={onCreated} />
    </FormDrawer>
  );
}

function RequestForm({ onClose, preset, onCreated }: Omit<Props, 'open'>) {
  const { t } = useTranslation();
  const presetType = (preset?.entityType === 'OWNER' ? 'VENDOR' : preset?.entityType) ?? 'VENDOR';
  const form = useZodForm(requestSchema, {
    entityType: presetType as (typeof REQUEST_ENTITY_TYPES)[number],
    entityId: preset?.entityId as string,
    kind: 'BLACKLIST',
    reasonCodeId: undefined as unknown as string,
    remarks: '',
    until: undefined,
  });
  const entityType = form.watch('entityType');
  const kind = form.watch('kind');
  const create = useIdempotentMutation<object, { id: string }>({
    mutationFn: async (body, config) =>
      (await api.post<{ id: string }>('/blacklist', body, config)).data,
    invalidate: [blKeys.all as unknown as string[]],
  });

  const onSubmit = async (v: z.output<typeof requestSchema>) => {
    try {
      const r = await create.mutateAsync({
        entityType: v.entityType,
        entityId: v.entityId,
        kind: v.kind,
        reasonCodeId: v.reasonCodeId,
        remarks: v.remarks,
        ...(v.until ? { until: dayjs(v.until).endOf('day').toISOString() } : {}),
      });
      notify.success(t('blacklist.request.sent'));
      onClose();
      onCreated?.(r.id);
    } catch (e) {
      const err = toAppError(e);
      if (err.status !== 422 || err.fieldErrors.length === 0) throw e;
      err.fieldErrors.forEach((fe, i) => {
        const key = `val.${fe.code.toLowerCase()}`;
        // the API's wording for a 180-day overrun says "12 months": use our own text for it
        const message =
          fe.code === 'RANGE_TOO_LONG'
            ? vmsg('blacklist.val.until_max', { n: MAX_SUSPENSION_DAYS })
            : vmsg(i18n.exists(key) ? key : 'val.server_generic', fe.params);
        form.setError(
          fe.field as keyof Values,
          { type: 'server', message },
          { shouldFocus: i === 0 },
        );
      });
      notify.error(
        err.fieldErrors
          .map((fe) =>
            fe.code === 'RANGE_TOO_LONG'
              ? t('blacklist.val.until_max', { n: MAX_SUSPENSION_DAYS })
              : fieldErrorText(fe.code, fe.params),
          )
          .join(' '),
      );
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="blacklist-request"
      guardUnsaved={false}
      submitLabel={t('blacklist.request.submit')}
      submittingLabel={t('blacklist.request.submitting')}
      extra={<Button onClick={onClose}>{t('common.button.cancel')}</Button>}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message={t('blacklist.request.info')}
      />
      {!preset && (
        <FormField<Values>
          name="entityType"
          label={t('blacklist.field.entity_type')}
          render={(f) => (
            <Radio.Group
              value={f.value}
              optionType="button"
              onChange={(e) => {
                f.onChange(e.target.value);
                form.setValue('entityId', undefined as unknown as string);
              }}
              options={REQUEST_ENTITY_TYPES.map((x) => ({
                value: x,
                label: t(`blacklist.entity.${x}`),
              }))}
            />
          )}
        />
      )}
      <FormField<Values>
        name="entityId"
        label={t(`blacklist.entity.${entityType}`)}
        render={(f, invalid, id) =>
          preset ? (
            <Input id={id} readOnly value={preset.label ?? preset.entityId} />
          ) : entityType === 'VENDOR' ? (
            <VendorSelect
              id={id}
              value={f.value as string | undefined}
              onChange={(v) => f.onChange(v as string)}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          ) : (
            <EntitySearch
              id={id}
              type={entityType as 'VEHICLE' | 'DRIVER'}
              value={f.value as string | undefined}
              onChange={f.onChange}
              invalid={invalid}
            />
          )
        }
      />
      <FormField<Values>
        name="kind"
        label={t('blacklist.field.kind')}
        render={(f) => (
          <Radio.Group
            value={f.value}
            optionType="button"
            onChange={(e) => f.onChange(e.target.value)}
            options={(['BLACKLIST', 'SUSPENSION'] as const).map((k) => ({
              value: k,
              label: t(`blacklist.kind.${k}`),
            }))}
          />
        )}
      />
      <FormField<Values>
        name="reasonCodeId"
        label={t('blacklist.field.reason')}
        render={(f, invalid, id) => (
          <ReasonSelect
            type="BLACKLIST"
            id={id}
            value={f.value as string | undefined}
            onChange={f.onChange}
            invalid={invalid}
          />
        )}
      />
      <FormField<Values>
        name="until"
        label={
          kind === 'SUSPENSION' ? t('blacklist.field.until') : t('blacklist.field.until_optional')
        }
        extra={
          kind === 'SUSPENSION'
            ? t('blacklist.field.until_hint', { n: MAX_SUSPENSION_DAYS })
            : undefined
        }
        render={(f, invalid, id) => (
          <DateInput
            id={id}
            value={f.value as string | undefined}
            onChange={f.onChange}
            onBlur={f.onBlur}
            invalid={invalid}
            min={dayjs().add(1, 'day')}
          />
        )}
      />
      <FormField<Values>
        name="remarks"
        label={t('blacklist.field.remarks')}
        render={(f, invalid, id) => (
          <Input.TextArea
            id={id}
            {...f}
            value={f.value as string}
            rows={4}
            maxLength={2000}
            showCount
            status={invalid ? 'error' : undefined}
            placeholder={t('blacklist.field.remarks_placeholder')}
          />
        )}
      />
    </Form>
  );
}
