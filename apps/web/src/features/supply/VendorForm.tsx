import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Flex, Input, Radio, Select, Typography } from 'antd';
import { isValidGSTIN, normalizeGSTIN } from 'gstin-utils';
import { useEffect } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { LocationSelect } from '../masters/shared';
import { VENDOR_TYPES, useSupplySave, type VendorDetail } from './api';
import {
  applySupplyErrors,
  nationalMobile,
  vendorBaseSchema,
  vendorCreateSchema,
  type VendorCreateValues,
} from './forms';
import { BranchSelect } from './ui';

const emptyContact = (primary: boolean) => ({
  name: '',
  mobile: '',
  whatsapp: '',
  consent: false,
  isPrimary: primary,
});

/** Contacts of a new vendor: one row each, exactly one primary, WhatsApp number and consent per person. */
function ContactRows() {
  const { t } = useTranslation();
  const { control, setValue, watch } = useFormContext<VendorCreateValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'contacts' });
  const rows = watch('contacts');
  return (
    <Flex vertical gap={12}>
      {fields.map((f, i) => (
        <Card
          key={f.id}
          size="small"
          title={t('supply.contact.n', { n: i + 1 })}
          extra={
            fields.length > 1 && (
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label={t('supply.contact.remove')}
                onClick={() => {
                  const wasPrimary = rows?.[i]?.isPrimary;
                  remove(i);
                  if (wasPrimary) setValue('contacts.0.isPrimary', true, { shouldDirty: true });
                }}
              />
            )
          }
        >
          <FormField<VendorCreateValues>
            name={`contacts.${i}.name`}
            label={t('supply.field.contact_name')}
          />
          <FormField<VendorCreateValues>
            name={`contacts.${i}.mobile`}
            label={t('supply.field.mobile')}
            render={(fld, invalid, id) => (
              <Input
                id={id}
                {...fld}
                value={fld.value as string}
                inputMode="tel"
                maxLength={16}
                prefix="+91"
                status={invalid ? 'error' : undefined}
              />
            )}
          />
          <FormField<VendorCreateValues>
            name={`contacts.${i}.whatsapp`}
            label={t('supply.field.whatsapp')}
            extra={t('supply.field.whatsapp_hint')}
            render={(fld, invalid, id) => (
              <Input
                id={id}
                {...fld}
                value={fld.value as string}
                inputMode="tel"
                maxLength={16}
                prefix="+91"
                status={invalid ? 'error' : undefined}
              />
            )}
          />
          <FormField<VendorCreateValues>
            name={`contacts.${i}.consent`}
            label={t('supply.field.consent')}
            render={(fld, _invalid, id) => (
              <Checkbox
                id={id}
                checked={!!fld.value}
                onChange={(e) => fld.onChange(e.target.checked)}
              >
                {t('supply.field.consent_text')}
              </Checkbox>
            )}
          />
          <Radio
            checked={!!rows?.[i]?.isPrimary}
            onChange={() =>
              fields.forEach((_x, j) =>
                setValue(`contacts.${j}.isPrimary`, j === i, { shouldDirty: true }),
              )
            }
          >
            {t('supply.field.primary')}
          </Radio>
        </Card>
      ))}
      {fields.length < 10 && (
        <Button icon={<PlusOutlined />} onClick={() => append(emptyContact(false))}>
          {t('supply.contact.add')}
        </Button>
      )}
    </Flex>
  );
}

/** Firm, GSTIN, PAN, base location, branch, language: shared by the create and edit forms. */
type BaseValues = z.input<typeof vendorBaseSchema>;

function BaseFields({ seed }: { seed: VendorDetail | null }) {
  const { t } = useTranslation();
  return (
    <>
      <FormField<BaseValues> name="firm" label={t('supply.field.firm')} />
      <FormField<BaseValues>
        name="gstin"
        label={t('supply.field.gstin')}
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
      <FormField<BaseValues>
        name="pan"
        label={t('supply.field.pan')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            maxLength={10}
            autoCapitalize="characters"
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
          />
        )}
      />
      <FormField<BaseValues>
        name="baseLocationId"
        label={t('supply.field.base_location')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange((v as string | undefined) ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            seed={seed?.baseLocation ? [seed.baseLocation] : []}
          />
        )}
      />
      <FormField<BaseValues>
        name="onboardingBranchId"
        label={t('supply.field.branch')}
        render={(f, invalid, id) => (
          <BranchSelect
            id={id}
            value={f.value as string}
            onChange={(v) => f.onChange(v ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
          />
        )}
      />
      <FormField<BaseValues>
        name="language"
        label={t('supply.field.language')}
        render={(f) => (
          <Radio.Group value={f.value} onChange={(e) => f.onChange(e.target.value)}>
            <Radio value="HI">{t('supply.lang.HI')}</Radio>
            <Radio value="EN">{t('supply.lang.EN')}</Radio>
          </Radio.Group>
        )}
      />
    </>
  );
}

const cleanGstin = (g?: string) => (g ? (normalizeGSTIN(g) ?? g) : undefined);
export const gstinOk = (g: string) => g === '' || isValidGSTIN(normalizeGSTIN(g) ?? '');

export function VendorCreateForm({
  onDone,
  setDirty,
}: {
  onDone: (created: VendorDetail) => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const form = useZodForm(vendorCreateSchema, {
    type: undefined as unknown as 'OWNER',
    firm: '',
    gstin: '',
    pan: '',
    baseLocationId: '',
    onboardingBranchId: '',
    language: 'HI',
    contacts: [emptyContact(true)],
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const contactsError =
    form.formState.errors.contacts?.root?.message ?? form.formState.errors.contacts?.message;

  const onSubmit = async (v: z.output<typeof vendorCreateSchema>) => {
    const body = {
      type: v.type,
      firm: v.firm,
      gstin: cleanGstin(v.gstin),
      pan: v.pan || undefined,
      baseLocationId: v.baseLocationId || undefined,
      onboardingBranchId: v.onboardingBranchId || undefined,
      language: v.language,
      contacts: v.contacts.map((c) => ({
        name: c.name,
        mobile: nationalMobile(c.mobile),
        whatsapp: c.whatsapp ? nationalMobile(c.whatsapp) : undefined,
        isPrimary: c.isPrimary,
        consent: c.consent,
      })),
    };
    try {
      const created = await save<VendorDetail>('post', '/vendors', body);
      notify.success(t('supply.toast.vendor_created'));
      onDone(created);
    } catch (e) {
      if (applySupplyErrors(form, e)) return;
      throw e;
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="vendor-create"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('supply.saving')}
    >
      <FormField<VendorCreateValues>
        name="type"
        label={t('supply.field.type')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            value={f.value}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            placeholder={t('supply.select.type_placeholder')}
            options={VENDOR_TYPES.map((v) => ({ value: v, label: t(`supply.type.${v}`) }))}
          />
        )}
      />
      <BaseFields seed={null} />
      <Typography.Title level={5}>{t('supply.field.contacts')}</Typography.Title>
      {typeof contactsError === 'string' && (
        <Alert
          type="error"
          showIcon
          role="alert"
          message={t(contactsError)}
          style={{ marginBottom: 12 }}
        />
      )}
      <ContactRows />
      <div style={{ height: 16 }} />
    </Form>
  );
}

export function VendorEditForm({
  vendor,
  onDone,
  setDirty,
}: {
  vendor: VendorDetail;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const form = useZodForm(vendorBaseSchema, {
    firm: vendor.firm,
    gstin: vendor.gstin ?? '',
    pan: vendor.pan ?? '',
    baseLocationId: vendor.baseLocationId ?? '',
    onboardingBranchId: vendor.onboardingBranchId ?? '',
    language: vendor.language,
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const onSubmit = async (v: z.output<typeof vendorBaseSchema>) => {
    const body = {
      firm: v.firm,
      gstin: cleanGstin(v.gstin),
      pan: v.pan || undefined,
      baseLocationId: v.baseLocationId || undefined,
      onboardingBranchId: v.onboardingBranchId || undefined,
      language: v.language,
    };
    try {
      await save('patch', `/vendors/${vendor.id}`, body);
      notify.success(t('supply.toast.saved'));
      onDone();
    } catch (e) {
      if (applySupplyErrors(form, e)) return;
      throw e;
    }
  };
  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="vendor-edit"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('supply.saving')}
    >
      <BaseFields seed={vendor} />
    </Form>
  );
}
