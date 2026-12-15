import { EyeOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Switch,
  Typography,
} from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { postChangeRequest, useNeedsChangeApproval } from '@/features/approvals/changeRequest';
import { useSaveIntegration, type IntegrationField, type IntegrationStatus } from './api';

type FormValues = Record<string, unknown> & { currentPassword?: string; reason?: string };

/** Initial form value of a field: secrets start empty (empty = keep), others show the value in use. */
function initial(f: IntegrationField): unknown {
  if (f.secret) return '';
  if (f.type === 'bool') return f.hint === 'true';
  if (f.type === 'number') return f.hint === null ? null : Number(f.hint);
  return f.hint ?? '';
}

/** Only fields the user changed are sent; "use server value" sends null, which removes the saved value. */
export function buildChanges(
  fields: IntegrationField[],
  v: FormValues,
  useServer: Record<string, boolean>,
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const f of fields.filter((x) => x.editable)) {
    if (useServer[f.name]) {
      out[f.name] = null;
      continue;
    }
    const raw = v[f.name];
    if (f.secret) {
      if (typeof raw === 'string' && raw.trim() !== '') out[f.name] = raw.trim();
      continue;
    }
    let next: string;
    if (f.type === 'bool') next = raw ? 'true' : 'false';
    else next = raw === null || raw === undefined ? '' : String(raw).trim();
    const before = f.type === 'bool' ? (f.hint === 'true' ? 'true' : 'false') : (f.hint ?? '');
    if (next !== before) out[f.name] = next === '' ? null : next;
  }
  return out;
}

export function fieldLabel(t: (k: string, o?: Record<string, unknown>) => string, name: string) {
  return t(`integrations.f.${name}`, { defaultValue: name });
}

/** Edit drawer for one integration (D-114). Saving asks for the signed-in user's password. */
export function IntegrationForm({
  integration,
  open,
  onClose,
  onReveal,
}: {
  integration: IntegrationStatus;
  open: boolean;
  onClose: () => void;
  onReveal: (field: IntegrationField) => void;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<FormValues>();
  const save = useSaveIntegration(integration.key);
  // MD / Director send the change for approval instead of saving (D-95); the approver applies it
  const viaApproval = useNeedsChangeApproval('config.manage');
  const [sending, setSending] = useState(false);
  const [useServer, setUseServer] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const editable = integration.fields.filter((f) => f.editable);
  const initialValues = useMemo(
    () => Object.fromEntries(editable.map((f) => [f.name, initial(f)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the drawer opens for another integration
    [integration.key, open],
  );

  const submit = async (v: FormValues) => {
    if (save.isPending) return;
    setError(null);
    const values = buildChanges(integration.fields, v, useServer);
    if (Object.keys(values).length === 0) {
      notify.info(t('integrations.nothing_changed'));
      return;
    }
    try {
      if (viaApproval) {
        if (sending) return;
        setSending(true);
        try {
          await postChangeRequest(
            'INTEGRATION_SETTINGS',
            { integration: integration.key, values },
            (v.reason ?? '').trim(),
          );
        } finally {
          setSending(false);
        }
        notify.success(t('integrations.sent_for_approval'));
        form.resetFields();
        setUseServer({});
        onClose();
        return;
      }
      await save.mutateAsync({ values, currentPassword: v.currentPassword ?? '' });
      notify.success(t('integrations.saved'));
      form.resetFields();
      setUseServer({});
      onClose();
    } catch (e) {
      const err = toAppError(e);
      form.setFieldValue('currentPassword', '');
      if (err.code === 'REAUTH_FAILED') {
        form.setFields([{ name: 'currentPassword', errors: [errorMessage(err)] }]);
        return;
      }
      if (err.fieldErrors.length) {
        form.setFields(
          err.fieldErrors.map((fe) => ({
            name: fe.field,
            errors: [t(`integrations.err.${fe.code}`, { defaultValue: fe.message ?? fe.code })],
          })),
        );
        return;
      }
      setError(errorMessage(err));
    }
  };

  const control = (f: IntegrationField) => {
    const disabled = !!useServer[f.name];
    switch (f.type) {
      case 'bool':
        return <Switch disabled={disabled} />;
      case 'select':
        return (
          <Select
            disabled={disabled}
            allowClear
            options={(f.options ?? []).map((o) => ({ value: o, label: o }))}
          />
        );
      case 'number':
        return <InputNumber disabled={disabled} min={0} style={{ width: '100%' }} />;
      case 'multiline':
        return (
          <Input.TextArea
            disabled={disabled}
            rows={4}
            autoComplete="off"
            spellCheck={false}
            placeholder={f.set ? t('integrations.keep_placeholder', { hint: f.hint }) : undefined}
          />
        );
      case 'secret':
        return (
          <Input.Password
            disabled={disabled}
            autoComplete="new-password"
            placeholder={f.set ? t('integrations.keep_placeholder', { hint: f.hint }) : undefined}
          />
        );
      default:
        return <Input disabled={disabled} inputMode={f.type === 'url' ? 'url' : undefined} />;
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      destroyOnHidden
      width="min(560px, 100vw)"
      title={t('integrations.edit_title', {
        name: t(`integrations.name.${integration.key}`, { defaultValue: integration.key }),
      })}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('integrations.edit_note')}
        description={integration.restartToApply ? t('integrations.restart_note') : undefined}
      />
      {error && (
        <Alert type="error" showIcon role="alert" message={error} style={{ marginBottom: 16 }} />
      )}
      <Form<FormValues>
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onFinish={(v) => void submit(v)}
        name={`integration-${integration.key}`}
      >
        {editable.map((f) => (
          <Form.Item
            key={f.name}
            name={f.name}
            valuePropName={f.type === 'bool' ? 'checked' : 'value'}
            label={
              <Space size={4} wrap>
                <span>{fieldLabel(t, f.name)}</span>
                {f.required && <Typography.Text type="danger">*</Typography.Text>}
                <Typography.Text type="secondary" code style={{ fontSize: 11 }}>
                  {f.name}
                </Typography.Text>
              </Space>
            }
            extra={
              <Space size="small" wrap>
                {f.secret && f.set && (
                  <Button
                    size="small"
                    type="link"
                    icon={<EyeOutlined />}
                    onClick={() => onReveal(f)}
                    style={{ paddingInline: 0 }}
                  >
                    {t('integrations.show_saved')}
                  </Button>
                )}
                {f.source === 'admin' && (
                  <Checkbox
                    checked={!!useServer[f.name]}
                    onChange={(e) => setUseServer((s) => ({ ...s, [f.name]: e.target.checked }))}
                  >
                    {t('integrations.use_server_value')}
                  </Checkbox>
                )}
              </Space>
            }
          >
            {control(f)}
          </Form.Item>
        ))}
        {viaApproval ? (
          <Form.Item
            name="reason"
            label={t('integrations.approval_reason')}
            extra={t('integrations.approval_note')}
            rules={[
              { required: true, message: t('val.required') },
              { min: 5, message: t('val.min_length', { n: 5 }) },
              { max: 300, message: t('val.max_length', { n: 300 }) },
            ]}
          >
            <Input.TextArea rows={2} maxLength={300} />
          </Form.Item>
        ) : (
          <Form.Item
            name="currentPassword"
            label={t('integrations.confirm_password')}
            rules={[{ required: true, message: t('val.required') }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
        )}
        <Space>
          <Button onClick={onClose}>{t('common.button.cancel')}</Button>
          <Button type="primary" htmlType="submit" loading={save.isPending || sending}>
            {viaApproval ? t('integrations.send_for_approval') : t('common.button.save')}
          </Button>
        </Space>
      </Form>
    </Drawer>
  );
}
