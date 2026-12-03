import { useQuery } from '@tanstack/react-query';
import { Input, Radio, Select } from 'antd';
import { isValidGSTIN, normalizeGSTIN } from 'gstin-utils';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { PIN_PATTERN, PinField, type PinLookup } from '@/components/PinField';
import { fetchPage, type Client, type EmployeeLite } from './api';
import {
  LocationSelect,
  applyConflictErrors,
  getJson,
  useDebounced,
  useMasterSave,
  useSimilarConfirm,
} from './shared';

export const clientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'val.required')
    .min(2, vmsg('val.min_length', { n: 2 }))
    .max(150, vmsg('val.max_length', { n: 150 })),
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^([A-Z0-9_-]{2,20})?$/, 'val.client_code_pattern'))
    .optional(),
  gstin: z
    .string()
    .trim()
    .refine((v) => v === '' || (isValidGSTIN(normalizeGSTIN(v) ?? '') && !!normalizeGSTIN(v)), {
      message: 'val.invalid_gstin',
    })
    .optional(),
  pin: z
    .string()
    .trim()
    .refine((v) => v === '' || PIN_PATTERN.test(v), 'val.invalid_pin')
    .optional(),
  cityId: z.string().optional(),
  accountOwnerId: z.string().optional(),
  defaultLanguage: z.enum(['EN', 'HI']),
});
type Values = z.input<typeof clientSchema>;

interface Vertical {
  id: string;
  code: string;
}

/** Account owner must be an active Marketing employee (R-44): the picker only lists those. */
function OwnerSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
  seed,
}: {
  value?: string;
  onChange: (v: string | undefined) => void;
  onBlur: () => void;
  id: string;
  invalid: boolean;
  seed?: EmployeeLite | null;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const verticals = useQuery({
    queryKey: ['masters', 'verticals'],
    queryFn: async () => {
      const r = await getJson<Vertical[] | { data: Vertical[] }>('/verticals');
      return Array.isArray(r) ? r : r.data;
    },
    staleTime: 10 * 60_000,
    retry: false,
    meta: { silent: true },
  });
  const marketingId = verticals.data?.find((v) => v.code === 'MARKETING')?.id;
  const owners = useQuery({
    queryKey: ['masters', 'owner-options', marketingId, q],
    queryFn: () =>
      fetchPage<EmployeeLite>('/employees', {
        verticalId: marketingId,
        status: 'ACTIVE',
        q,
        pageSize: 20,
      }),
    enabled: !!marketingId,
    meta: { silent: true },
  });
  const options = new Map<string, string>();
  if (seed) options.set(seed.id, seed.name);
  (owners.data?.data ?? []).forEach((e) => options.set(e.id, e.name));
  const unavailable = verticals.isError || (verticals.isSuccess && !marketingId);

  return (
    <Select
      id={id}
      showSearch
      allowClear
      value={value || undefined}
      onChange={(v) => onChange(v)}
      onBlur={onBlur}
      onSearch={setText}
      filterOption={false}
      status={invalid ? 'error' : undefined}
      loading={verticals.isPending || owners.isFetching}
      disabled={unavailable && !value}
      options={[...options].map(([v, label]) => ({ value: v, label }))}
      placeholder={t(
        unavailable ? 'masters.client.owner_unavailable' : 'masters.client.owner_placeholder',
      )}
    />
  );
}

export function ClientForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: Client | null;
  onDone: (saved: Client | null) => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useMasterSave();
  const confirmSimilar = useSimilarConfirm();
  const [citySeed, setCitySeed] = useState(editing?.city ? [editing.city] : []);
  const form = useZodForm(clientSchema, {
    name: editing?.name ?? '',
    code: editing?.code ?? '',
    gstin: editing?.gstin ?? '',
    pin: '',
    cityId: editing?.cityId ?? '',
    accountOwnerId: editing?.accountOwnerId ?? '',
    defaultLanguage: editing?.defaultLanguage ?? 'EN',
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);

  /** PIN -> the master city with that PIN (if any); otherwise the user picks the city by name. */
  const onPin = (r: PinLookup) => {
    if (r.locationId) {
      setCitySeed([{ id: r.locationId, name: r.city, state: r.state }]);
      form.setValue('cityId', r.locationId, { shouldDirty: true, shouldValidate: true });
    } else {
      notify.info(t('masters.client.pin_no_city', { city: r.city }));
    }
  };

  const onSubmit = async (v: z.output<typeof clientSchema>) => {
    const gstin = v.gstin ? (normalizeGSTIN(v.gstin) ?? v.gstin) : '';
    const body = {
      name: v.name,
      code: v.code || (editing ? null : undefined),
      gstin: gstin || (editing ? null : undefined),
      cityId: v.cityId || (editing ? null : undefined),
      accountOwnerId: v.accountOwnerId || (editing ? null : undefined),
      defaultLanguage: v.defaultLanguage,
    };
    try {
      const saved = editing
        ? await save<Client>('patch', `/clients/${editing.id}`, body)
        : await confirmSimilar((c) =>
            save<Client>('post', '/clients', c ? { ...body, confirmDuplicate: true } : body),
          );
      if (!saved) return;
      notify.success(t(editing ? 'masters.toast.saved' : 'masters.client.created_add_contacts'));
      onDone(editing ? null : saved);
    } catch (e) {
      if (applyConflictErrors(form, e)) return;
      throw e;
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="client"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values> name="name" label={t('masters.client.field.name')} />
      <FormField<Values>
        name="code"
        label={t('masters.client.field.code')}
        extra={t('masters.client.code_hint')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            maxLength={20}
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values>
        name="gstin"
        label={t('masters.client.field.gstin')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            maxLength={15}
            autoCapitalize="characters"
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
          />
        )}
      />
      <FormField<Values>
        name="pin"
        label={t('masters.client.field.pin')}
        extra={t('masters.client.pin_hint')}
        render={(f, invalid, id) => (
          <PinField
            id={id}
            value={f.value as string}
            onChange={f.onChange}
            onBlur={f.onBlur}
            invalid={invalid}
            onResolved={onPin}
          />
        )}
      />
      <FormField<Values>
        name="cityId"
        label={t('masters.client.field.city')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange((v as string | undefined) ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            seed={citySeed}
          />
        )}
      />
      <FormField<Values>
        name="accountOwnerId"
        label={t('masters.client.field.owner')}
        extra={t('masters.client.owner_hint')}
        render={(f, invalid, id) => (
          <OwnerSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange(v ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            seed={editing?.accountOwner}
          />
        )}
      />
      <FormField<Values>
        name="defaultLanguage"
        label={t('masters.client.field.language')}
        render={(f) => (
          <Radio.Group value={f.value} onChange={(e) => f.onChange(e.target.value)}>
            <Radio value="EN">{t('masters.client.lang.en')}</Radio>
            <Radio value="HI">{t('masters.client.lang.hi')}</Radio>
          </Radio.Group>
        )}
      />
    </Form>
  );
}
