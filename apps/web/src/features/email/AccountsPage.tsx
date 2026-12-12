import {
  CheckCircleFilled,
  EyeOutlined,
  ExclamationCircleFilled,
  PlusOutlined,
  StopOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Space, Switch, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { RevealSecretModal } from '@/components/SecretReveal';
import { Form, FormField, useZodForm } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { formatDateTime } from '@/lib/dates';
import { emailKeys, useAccounts, type EmailAccount } from './api';

const connectSchema = z
  .object({
    address: z.string().trim().min(1, 'val.required').email('val.email'),
    displayName: z.string().trim().max(100).optional(),
    provider: z.enum(['ZOHO_API', 'IMAP_SMTP']),
    imapHost: z.string().trim().max(100).optional(),
    smtpHost: z.string().trim().max(100).optional(),
    password: z.string().max(200).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.provider !== 'IMAP_SMTP') return;
    for (const f of ['imapHost', 'smtpHost', 'password'] as const)
      if (!v[f]?.trim()) ctx.addIssue({ code: 'custom', path: [f], message: 'val.required' });
  });
type ConnectValues = z.input<typeof connectSchema>;

function ConnectDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const form = useZodForm(connectSchema, { address: '', displayName: '', provider: 'ZOHO_API' });
  const provider = form.watch('provider');
  return (
    <FormDrawer open={open} title={t('email.accounts.connect')} onClose={onClose}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('email.accounts.connect_note')}
      />
      <Form
        form={form}
        name="connect-mailbox"
        submitLabel={t('email.accounts.connect_submit')}
        submittingLabel={t('settings.saving')}
        extra={<Button onClick={onClose}>{t('common.button.cancel')}</Button>}
        onSubmit={async (v) => {
          const body = {
            address: v.address,
            provider: v.provider,
            ...(v.displayName ? { displayName: v.displayName } : {}),
            ...(v.provider === 'IMAP_SMTP'
              ? { imapHost: v.imapHost, smtpHost: v.smtpHost, password: v.password }
              : {}),
          };
          const res = await api.post<{ account: EmailAccount | null; authUrl: string | null }>(
            '/email/accounts',
            body,
          );
          await qc.invalidateQueries({ queryKey: emailKeys.accounts });
          if (res.data.authUrl) {
            window.location.assign(res.data.authUrl);
            return;
          }
          notify.success(t('email.accounts.connected'));
          onClose();
        }}
      >
        <FormField<ConnectValues>
          name="address"
          label={t('email.accounts.address')}
          render={(f, inv, id) => (
            <Input {...f} id={id} inputMode="email" status={inv ? 'error' : undefined} />
          )}
        />
        <FormField<ConnectValues>
          name="displayName"
          label={t('email.accounts.display_name')}
          render={(f, _i, id) => <Input id={id} value={f.value ?? ''} onChange={f.onChange} />}
        />
        <FormField<ConnectValues>
          name="provider"
          label={t('email.accounts.provider')}
          render={(f, _i, id) => (
            <Select
              id={id}
              value={f.value as string}
              onChange={f.onChange}
              options={[
                { value: 'ZOHO_API', label: t('email.accounts.provider_zoho') },
                { value: 'IMAP_SMTP', label: t('email.accounts.provider_imap') },
              ]}
            />
          )}
        />
        {provider === 'IMAP_SMTP' && (
          <>
            <FormField<ConnectValues>
              name="imapHost"
              label={t('email.accounts.imap_host')}
              render={(f, inv, id) => (
                <Input
                  id={id}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                  status={inv ? 'error' : undefined}
                />
              )}
            />
            <FormField<ConnectValues>
              name="smtpHost"
              label={t('email.accounts.smtp_host')}
              render={(f, inv, id) => (
                <Input
                  id={id}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                  status={inv ? 'error' : undefined}
                />
              )}
            />
            <FormField<ConnectValues>
              name="password"
              label={t('email.accounts.password')}
              render={(f, inv, id) => (
                <Input.Password
                  id={id}
                  autoComplete="new-password"
                  value={f.value ?? ''}
                  onChange={f.onChange}
                  status={inv ? 'error' : undefined}
                />
              )}
            />
          </>
        )}
      </Form>
    </FormDrawer>
  );
}

function StatusTag({ a }: { a: EmailAccount }) {
  const { t } = useTranslation();
  if (!a.isActive)
    return <Tag icon={<StopOutlined />}>{t('email.accounts.status_disconnected')}</Tag>;
  if (a.status === 'CONNECTED')
    return (
      <Tag icon={<CheckCircleFilled />} color="success">
        {t('email.accounts.status_connected')}
      </Tag>
    );
  return (
    <Tag icon={<ExclamationCircleFilled />} color="warning">
      {t(`email.accounts.status_${a.status.toLowerCase()}`, {
        defaultValue: t('email.accounts.status_error'),
      })}
    </Tag>
  );
}

/** Channel settings for email (ATOL-525): mailboxes, AI consent per mailbox, auto-acknowledge, sync and disconnect. */
export default function AccountsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const [connect, setConnect] = useState(false);
  const [disconnecting, setDisconnecting] = useState<EmailAccount | null>(null);
  const [revealing, setRevealing] = useState<EmailAccount | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const patch = async (a: EmailAccount, body: object) => {
    setBusy(a.id);
    try {
      await api.patch(`/email/accounts/${a.id}`, body);
      await qc.invalidateQueries({ queryKey: emailKeys.accounts });
      notify.success(t('settings.toast.saved'));
    } finally {
      setBusy(null);
    }
  };
  const sync = async (a: EmailAccount) => {
    setBusy(a.id);
    try {
      await api.post(`/email/accounts/${a.id}/sync`);
      await qc.invalidateQueries({ queryKey: emailKeys.accounts });
      notify.success(t('email.accounts.synced'));
    } finally {
      setBusy(null);
    }
  };

  const columns: AdminColumn<EmailAccount>[] = [
    {
      key: 'address',
      title: t('email.accounts.address'),
      card: 'title',
      render: (a) => (
        <div>
          <Typography.Text strong>{a.address}</Typography.Text>
          {a.displayName && (
            <Typography.Text type="secondary" style={{ display: 'block' }}>
              {a.displayName}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      title: t('email.list.status'),
      card: 'badge',
      render: (a) => <StatusTag a={a} />,
    },
    {
      key: 'sync',
      title: t('email.accounts.last_sync'),
      priority: 2,
      render: (a) => (
        <div>
          {a.lastSyncAt ? formatDateTime(a.lastSyncAt) : t('common.dash')}
          {a.lastSyncError && (
            <Typography.Text type="danger" style={{ display: 'block', fontSize: 12 }}>
              {a.lastSyncError}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      key: 'ai',
      title: t('email.accounts.ai_consent'),
      priority: 2,
      render: (a) => (
        <Switch
          checked={a.aiConsent}
          loading={busy === a.id}
          disabled={!a.isActive}
          aria-label={t('email.accounts.ai_consent')}
          onChange={(v) => void patch(a, { aiConsent: v })}
        />
      ),
    },
    {
      key: 'ack',
      title: t('email.accounts.auto_ack'),
      priority: 3,
      render: (a) => (
        <Space direction="vertical" size={2}>
          <Switch
            checked={a.autoAck}
            loading={busy === a.id}
            disabled={!a.isActive || a.autoAckGlobal === false}
            aria-label={t('email.accounts.auto_ack')}
            onChange={(v) => void patch(a, { autoAck: v })}
          />
          {a.autoAckGlobal === false && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('email.accounts.auto_ack_global_off')}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      key: 'actions',
      title: '',
      card: 'actions',
      render: (a) => (
        <Space wrap size={4}>
          <Button
            size="small"
            icon={<SyncOutlined />}
            disabled={!a.isActive || a.status !== 'CONNECTED'}
            loading={busy === a.id}
            onClick={() => void sync(a)}
          >
            {t('email.accounts.sync')}
          </Button>
          {a.provider === 'IMAP_SMTP' && a.isActive && (
            <Button
              size="small"
              icon={<EyeOutlined />}
              aria-label={t('secret.show_password')}
              title={t('secret.show_password')}
              onClick={() => setRevealing(a)}
            />
          )}
          {a.isActive && (
            <Button size="small" danger onClick={() => setDisconnecting(a)}>
              {t('email.accounts.disconnect')}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <PageContainer
      title={t('email.accounts.title')}
      extra={[
        <Button key="c" type="primary" icon={<PlusOutlined />} onClick={() => setConnect(true)}>
          {t('email.accounts.connect')}
        </Button>,
      ]}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('email.accounts.consent_note')}
      />
      <AdminTable<EmailAccount>
        query={{ ...accounts, data: accounts.data ? { data: accounts.data } : undefined }}
        columns={columns}
        rowKey={(a) => a.id}
        ariaLabel={t('email.accounts.title')}
        empty={{
          title: t('email.accounts.empty'),
          action: (
            <Button type="primary" onClick={() => setConnect(true)}>
              {t('email.accounts.connect')}
            </Button>
          ),
        }}
      />
      <RevealSecretModal
        open={!!revealing}
        title={t('secret.title_password', { name: revealing?.address ?? '' })}
        requirePassword
        onClose={() => setRevealing(null)}
        reveal={async (currentPassword) =>
          (
            await api.post<{ secret: string }>(`/email/accounts/${revealing!.id}/reveal-secret`, {
              currentPassword,
            })
          ).data.secret
        }
      />
      <ConnectDrawer open={connect} onClose={() => setConnect(false)} />
      <ActionDialog
        open={!!disconnecting}
        danger
        title={t('email.accounts.disconnect')}
        okText={t('email.accounts.disconnect')}
        intro={t('email.accounts.disconnect_note')}
        schema={z.object({ reason: z.string().trim().min(3, 'val.required').max(300) })}
        defaults={{ reason: '' }}
        onClose={() => setDisconnecting(null)}
        onSubmit={async (v) => {
          await api.post(`/email/accounts/${disconnecting?.id}/disconnect`, { reason: v.reason });
          await qc.invalidateQueries({ queryKey: emailKeys.accounts });
          notify.success(t('email.accounts.disconnected'));
        }}
      >
        {() => (
          <FormField
            name="reason"
            label={t('email.accounts.reason')}
            render={(f, _i, fid) => (
              <Input id={fid} maxLength={300} value={f.value ?? ''} onChange={f.onChange} />
            )}
          />
        )}
      </ActionDialog>
    </PageContainer>
  );
}
