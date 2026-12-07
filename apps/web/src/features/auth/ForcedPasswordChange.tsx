import { LockOutlined, LogoutOutlined } from '@ant-design/icons';
import { App, Button, Input, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { changePassword, logout } from '@/api/auth';
import { Form, FormField, useZodForm } from '@/components/Form';
import { AuthShell } from './AuthShell';
import { changePasswordSchema, type ChangePasswordValues } from './schemas';

/**
 * Shown instead of the whole app while the administrator's temporary password is still in force (the API answers
 * PASSWORD_CHANGE_REQUIRED for everything else). The only other action is signing out.
 */
export default function ForcedPasswordChange() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const form = useZodForm(changePasswordSchema, {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [leaving, setLeaving] = useState(false);

  const signOut = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await logout();
    } catch {
      void message.warning(t('auth.logout_failed'));
    } finally {
      setLeaving(false);
    }
  };

  return (
    <AuthShell>
      <Typography.Title level={2}>{t('auth.forced_change.title')}</Typography.Title>
      <Typography.Paragraph type="secondary">
        {t('auth.forced_change.subtitle')}
      </Typography.Paragraph>
      <Form<ChangePasswordValues>
        name="forced-password-change"
        form={form}
        guardUnsaved={false}
        submitBlock
        submitLabel={t('auth.forced_change.submit')}
        submittingLabel={t('auth.forced_change.submitting')}
        onSubmit={(v) =>
          changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword })
        }
      >
        <FormField<ChangePasswordValues>
          name="currentPassword"
          label={t('auth.forced_change.current.label')}
          render={(field, invalid, id) => (
            <Input.Password
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<LockOutlined />}
              placeholder={t('auth.forced_change.current.placeholder')}
              autoComplete="current-password"
            />
          )}
        />
        <FormField<ChangePasswordValues>
          name="newPassword"
          label={t('auth.forced_change.new.label')}
          extra={t('auth.forced_change.new.hint')}
          render={(field, invalid, id) => (
            <Input.Password
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<LockOutlined />}
              placeholder={t('auth.forced_change.new.placeholder')}
              autoComplete="new-password"
            />
          )}
        />
        <FormField<ChangePasswordValues>
          name="confirmPassword"
          label={t('auth.forced_change.confirm.label')}
          render={(field, invalid, id) => (
            <Input.Password
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<LockOutlined />}
              placeholder={t('auth.forced_change.confirm.placeholder')}
              autoComplete="new-password"
            />
          )}
        />
      </Form>
      <Button
        type="link"
        icon={<LogoutOutlined />}
        loading={leaving}
        style={{ padding: 0, marginTop: 12 }}
        onClick={signOut}
      >
        {t('auth.forced_change.sign_out')}
      </Button>
    </AuthShell>
  );
}
