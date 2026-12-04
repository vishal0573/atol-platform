import { CheckCircleFilled } from '@ant-design/icons';
import { App, Button, Result, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { requestPasswordReset, resetPassword, type PasswordForgotResult } from '@/api/auth';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { useAuthStore } from '@/stores/authStore';
import { AuthShell } from './AuthShell';
import { ForgotRequestForm, ForgotResetForm } from './ForgotPasswordForms';

type Step = { name: 'identifier' } | { name: 'reset' } | { name: 'done' };

/** Staff self-service password reset: identifier, then OTP + new password (D-86, M12). */
export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const status = useAuthStore((s) => s.status);
  const [step, setStep] = useState<Step>({ name: 'identifier' });
  const [identifier, setIdentifier] = useState('');
  const [challenge, setChallenge] = useState<PasswordForgotResult | null>(null);

  if (status === 'authenticated') return <Navigate to="/" replace />;

  const request = async (id: string) => {
    setChallenge(await requestPasswordReset(id));
    setIdentifier(id);
  };

  return (
    <AuthShell>
      <Typography.Title level={2}>
        {step.name === 'done' ? t('auth.forgot.done.title') : t('auth.forgot.title')}
      </Typography.Title>
      {step.name === 'identifier' && (
        <ForgotRequestForm
          initial={identifier}
          onRequest={async (id) => {
            await request(id);
            setStep({ name: 'reset' });
          }}
        />
      )}
      {step.name === 'reset' && challenge && (
        <ForgotResetForm
          // a fresh challenge restarts the countdown
          key={challenge.challengeId}
          resendAfterSec={challenge.resendAfterSec}
          onReset={async ({ code, newPassword }) => {
            await resetPassword({ identifier, code, newPassword });
            setStep({ name: 'done' });
          }}
          onResend={async () => {
            try {
              await request(identifier);
              void message.success(t('auth.forgot.resent'));
            } catch (e) {
              throw new Error(errorMessage(toAppError(e)));
            }
          }}
          onChangeIdentifier={() => setStep({ name: 'identifier' })}
        />
      )}
      {step.name === 'done' && (
        <Result
          status="success"
          icon={<CheckCircleFilled />}
          subTitle={t('auth.forgot.done.body')}
          extra={
            <Button
              type="primary"
              size="large"
              block
              onClick={() => navigate('/login', { replace: true })}
            >
              {t('auth.forgot.done.cta')}
            </Button>
          }
          style={{ padding: 0 }}
        />
      )}
      {step.name !== 'done' && (
        <div style={{ marginTop: 16 }}>
          <Link to="/login">{t('auth.forgot.back_to_login')}</Link>
        </div>
      )}
    </AuthShell>
  );
}
