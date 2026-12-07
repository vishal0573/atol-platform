import { PhoneOutlined } from '@ant-design/icons';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from '@/api/auth';
import { safeNext } from '@/app/guards';
import { useAuthStore } from '@/stores/authStore';
import { AuthShell } from './AuthShell';
import { LoginForm } from './LoginForm';
import { usePublicHelpdesk } from './helpdesk';

/** W-AUTH-01 sign-in. */
export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = useAuthStore((s) => s.status);
  const next = safeNext(params.get('next'));
  // The number comes from the settings (help.helpdeskPhone); no number set = no button.
  const helpdesk = usePublicHelpdesk().data;

  if (status === 'authenticated') return <Navigate to={next} replace />;

  return (
    <AuthShell>
      <Typography.Title level={2}>{t('auth.login.title')}</Typography.Title>
      <Typography.Paragraph type="secondary">{t('auth.login.subtitle')}</Typography.Paragraph>
      <LoginForm
        onLogin={async (input) => {
          await login(input);
          navigate(next, { replace: true });
        }}
      />
      <div style={{ marginTop: 12 }}>
        <Link to="/forgot-password">{t('auth.login.forgot')}</Link>
      </div>
      {helpdesk && (
        <Typography.Link
          href={`tel:${helpdesk}`}
          style={{ display: 'inline-block', marginTop: 16 }}
        >
          <PhoneOutlined /> {t('auth.login.helpdesk')}
        </Typography.Link>
      )}
    </AuthShell>
  );
}
