import {
  CheckCircleFilled,
  CloseCircleFilled,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { App, Button, Card, Checkbox, Flex, Input, Tag, Typography } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { type z } from 'zod';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { errorMessage } from '@/api/errorHandler';
import { Form, FormField, useZodForm } from '@/components/Form';
import { statusColours } from '@/theme';
import { FormDrawer } from '../masters/shared';
import { formatMobile, useSupplySave, type VendorContact } from './api';
import { applySupplyErrors, contactEditSchema, nationalMobile } from './forms';
import { useState } from 'react';

type Values = z.input<typeof contactEditSchema>;

function ConsentTag({ yes }: { yes: boolean }) {
  const { t } = useTranslation();
  const c = statusColours[yes ? 'green' : 'grey'];
  const Icon = yes ? CheckCircleFilled : CloseCircleFilled;
  return (
    <Tag
      icon={<Icon style={{ color: c.solid }} />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
    >
      {t(yes ? 'supply.consent.yes' : 'supply.consent.no')}
    </Tag>
  );
}

function ContactForm({
  vendorId,
  editing,
  onDone,
  setDirty,
}: {
  vendorId: string;
  editing: VendorContact | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const strip = (m: string | null | undefined) => (m ?? '').replace(/^91(?=\d{10}$)/, '');
  const form = useZodForm(contactEditSchema, {
    name: editing?.name ?? '',
    mobile: strip(editing?.mobile),
    whatsapp: editing && editing.whatsapp !== editing.mobile ? strip(editing.whatsapp) : '',
    consent: editing?.whatsappConsent ?? false,
    isPrimary: editing?.isPrimary ?? false,
  });
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const onSubmit = async (v: z.output<typeof contactEditSchema>) => {
    const body = {
      name: v.name,
      mobile: nationalMobile(v.mobile),
      whatsapp: v.whatsapp ? nationalMobile(v.whatsapp) : undefined,
      isPrimary: v.isPrimary || undefined,
      ...(!editing || editing.whatsappConsent !== v.consent ? { consent: v.consent } : {}),
    };
    try {
      if (editing) await save('patch', `/vendors/${vendorId}/contacts/${editing.id}`, body);
      else await save('post', `/vendors/${vendorId}/contacts`, body);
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
      name="vendor-contact"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('supply.saving')}
    >
      <FormField<Values> name="name" label={t('supply.field.contact_name')} />
      <FormField<Values>
        name="mobile"
        label={t('supply.field.mobile')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            inputMode="tel"
            maxLength={16}
            prefix="+91"
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values>
        name="whatsapp"
        label={t('supply.field.whatsapp')}
        extra={t('supply.field.whatsapp_hint')}
        render={(f, invalid, id) => (
          <Input
            id={id}
            {...f}
            value={f.value as string}
            inputMode="tel"
            maxLength={16}
            prefix="+91"
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<Values>
        name="consent"
        label={t('supply.field.consent')}
        render={(f, _i, id) => (
          <Checkbox id={id} checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
            {t('supply.field.consent_text')}
          </Checkbox>
        )}
      />
      {!editing?.isPrimary && (
        <FormField<Values>
          name="isPrimary"
          label={t('supply.field.primary')}
          render={(f, _i, id) => (
            <Checkbox id={id} checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
              {t('supply.contact.make_primary')}
            </Checkbox>
          )}
        />
      )}
    </Form>
  );
}

/** Contacts of a vendor: WhatsApp number and consent per person, add / edit / remove (soft). */
export function ContactsPanel({
  vendorId,
  contacts,
  canManage,
}: {
  vendorId: string;
  contacts: VendorContact[];
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const save = useSupplySave();
  const [drawer, setDrawer] = useState<{ editing: VendorContact | null } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const active = contacts.filter((c) => c.isActive);

  const remove = (c: VendorContact) =>
    modal.confirm({
      title: t('supply.contact.remove_title', { name: c.name }),
      content: t('supply.contact.remove_body'),
      okText: t('supply.contact.remove'),
      cancelText: t('common.button.cancel'),
      okButtonProps: { danger: true },
      onOk: async () => {
        setRemoving(c.id);
        try {
          await save('delete', `/vendors/${vendorId}/contacts/${c.id}`);
          notify.success(t('supply.toast.contact_removed'));
        } catch (e) {
          notify.error(errorMessage(toAppError(e)));
        } finally {
          setRemoving(null);
        }
      },
    });

  return (
    <>
      <Flex vertical gap={8}>
        {active.map((c) => (
          <Card key={c.id} size="small" data-testid="contact-card">
            <Flex justify="space-between" align="start" gap={8} wrap>
              <div style={{ minWidth: 0 }}>
                <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
                  {c.name}
                </Typography.Text>{' '}
                {c.isPrimary && <Tag color="blue">{t('supply.field.primary')}</Tag>}
                <div>
                  {t('supply.field.mobile')}: {formatMobile(c.mobile)}
                </div>
                <div>
                  {t('supply.field.whatsapp')}: {formatMobile(c.whatsapp ?? c.mobile)}
                </div>
              </div>
              <Flex vertical align="end" gap={8}>
                <ConsentTag yes={c.whatsappConsent} />
                {canManage && (
                  <Flex gap={8}>
                    <Button size="small" onClick={() => setDrawer({ editing: c })}>
                      {t('supply.action.edit')}
                    </Button>
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={t('supply.contact.remove')}
                      loading={removing === c.id}
                      onClick={() => remove(c)}
                    />
                  </Flex>
                )}
              </Flex>
            </Flex>
          </Card>
        ))}
        {canManage && (
          <Button icon={<PlusOutlined />} onClick={() => setDrawer({ editing: null })}>
            {t('supply.contact.add')}
          </Button>
        )}
      </Flex>
      <FormDrawer
        open={!!drawer}
        title={t(drawer?.editing ? 'supply.contact.edit' : 'supply.contact.add')}
        onClose={() => setDrawer(null)}
      >
        {(setDirty) => (
          <ContactForm
            key={drawer?.editing?.id ?? 'new'}
            vendorId={vendorId}
            editing={drawer?.editing ?? null}
            onDone={() => setDrawer(null)}
            setDirty={setDirty}
          />
        )}
      </FormDrawer>
    </>
  );
}
