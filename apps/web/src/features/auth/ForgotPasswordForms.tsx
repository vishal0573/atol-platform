import { KeyOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { Button, Input, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form, FormField, useZodForm } from '@/components/Form';
import {
  forgotSchema,
  normaliseIdentifier,
  resetSchema,
  type ForgotValues,
  type ResetValues,
} from './schemas';

/** Step 1: identifier. The server always answers the same way, so the screen never says whether the account exists. */
export function ForgotRequestForm({
  initial = '',
  onRequest,
}: {
  initial?: string;
  onRequest: (identifier: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const form = useZodForm(forgotSchema, { identifier: initial });
  return (
    <>
      <Typography.Paragraph type="secondary">
        {t('auth.forgot.step1.subtitle')}
      </Typography.Paragraph>
      <Form<ForgotValues>
        name="forgot"
        form={form}
        guardUnsaved={false}
        submitBlock
        submitLabel={t('auth.forgot.step1.submit')}
        submittingLabel={t('auth.forgot.step1.submitting')}
        onSubmit={(v) => onRequest(normaliseIdentifier(v.identifier))}
      >
        <FormField<ForgotValues>
          name="identifier"
          label={t('auth.login.identifier.label')}
          render={(field, invalid, id) => (
            <Input
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<UserOutlined />}
              placeholder={t('auth.login.identifier.placeholder')}
              autoComplete="username"
              inputMode="email"
            />
          )}
        />
      </Form>
    </>
  );
}

/** Step 2: OTP + new password + confirmation, with a resend countdown and a way back to step 1. */
export function ForgotResetForm({
  resendAfterSec,
  onReset,
  onResend,
  onChangeIdentifier,
}: {
  resendAfterSec: number;
  onReset: (v: { code: string; newPassword: string }) => Promise<void>;
  onResend: () => Promise<void>;
  onChangeIdentifier: () => void;
}) {
  const { t } = useTranslation();
  const form = useZodForm(resetSchema, { code: '', newPassword: '', confirmPassword: '' });
  const [wait, setWait] = useState(resendAfterSec);
  const [resending, setResending] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  useEffect(() => setWait(resendAfterSec), [resendAfterSec]);
  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const resend = async () => {
    if (resending || wait > 0) return; // double-click protection
    setResending(true);
    setResendError(null);
    try {
      await onResend();
    } catch (e) {
      setResendError((e as Error).message);
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <Typography.Paragraph type="secondary">
        {t('auth.forgot.step2.subtitle')}
      </Typography.Paragraph>
      <Form<ResetValues>
        name="reset-password"
        form={form}
        guardUnsaved={false}
        submitBlock
        submitLabel={t('auth.forgot.step2.submit')}
        submittingLabel={t('auth.forgot.step2.submitting')}
        onSubmit={(v) => onReset({ code: v.code, newPassword: v.newPassword })}
      >
        <FormField<ResetValues>
          name="code"
          label={t('auth.forgot.step2.code.label')}
          render={(field, invalid, id) => (
            <Input
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<KeyOutlined />}
              placeholder={t('auth.forgot.step2.code.placeholder')}
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
            />
          )}
        />
        <FormField<ResetValues>
          name="newPassword"
          label={t('auth.forgot.step2.password.label')}
          extra={t('auth.forgot.step2.password.hint')}
          render={(field, invalid, id) => (
            <Input.Password
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<LockOutlined />}
              placeholder={t('auth.forgot.step2.password.placeholder')}
              autoComplete="new-password"
            />
          )}
        />
        <FormField<ResetValues>
          name="confirmPassword"
          label={t('auth.forgot.step2.confirm.label')}
          render={(field, invalid, id) => (
            <Input.Password
              {...field}
              id={id}
              size="large"
              status={invalid ? 'error' : undefined}
              prefix={<LockOutlined />}
              placeholder={t('auth.forgot.step2.confirm.placeholder')}
              autoComplete="new-password"
            />
          )}
        />
      </Form>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          marginTop: 12,
        }}
      >
        <Button
          type="link"
          style={{ padding: 0 }}
          disabled={wait > 0}
          loading={resending}
          onClick={resend}
        >
          {wait > 0 ? t('auth.forgot.resend_in', { sec: wait }) : t('auth.forgot.resend')}
        </Button>
        {resendError && (
          <Typography.Text type="danger" role="alert">
            {resendError}
          </Typography.Text>
        )}
        <Button type="link" style={{ padding: 0 }} onClick={onChangeIdentifier}>
          {t('auth.forgot.step2.change_identifier')}
        </Button>
      </div>
    </>
  );
}
