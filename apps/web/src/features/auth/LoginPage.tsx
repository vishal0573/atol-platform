import { PhoneOutlined } from '@ant-design/icons';
import { Card, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from '@/api/auth';
import { safeNext } from '@/app/guards';
import { LanguageToggle } from '@/components/LanguageToggle';
import { useBp } from '@/hooks/useBp';
import { useAuthStore } from '@/stores/authStore';
import { brand, neutral } from '@/theme';
import { LoginForm } from './LoginForm';

const HELPDESK = import.meta.env.VITE_HELPDESK_PHONE;

/** W-AUTH-01: split layout, navy brand panel left (a 120 px band below 768), form right (design 03 s10.5). */
export default function LoginPage() {
  const { t } = useTranslation();
  const bp = useBp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = useAuthStore((s) => s.status);
  const next = safeNext(params.get('next'));
  const narrow = bp === 'xs' || bp === 'sm';

  if (status === 'authenticated') return <Navigate to={next} replace />;

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: narrow ? 'column' : 'row',
        background: neutral.white,
      }}
    >
      <aside
        style={{
          background: brand.navy,
          color: neutral.white,
          flex: narrow ? '0 0 120px' : '0 0 42%',
          display: 'flex',
          flexDirection: narrow ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: 24,
          position: 'relative',
        }}
      >
        <div style={{ background: neutral.white, borderRadius: 16, padding: 12, display: 'flex' }}>
          <img
            src="/atol-logo.png"
            alt={t('app.name')}
            width={narrow ? 56 : 96}
            height={narrow ? 56 : 96}
          />
        </div>
        <div style={{ textAlign: narrow ? 'start' : 'center' }}>
          <Typography.Title level={narrow ? 4 : 2} style={{ color: neutral.white, margin: 0 }}>
            {t('app.title')}
          </Typography.Title>
          <Typography.Text style={{ color: brand.lime }}>{t('app.tagline')}</Typography.Text>
          {!narrow && (
            <Typography.Paragraph style={{ color: neutral.white, marginTop: 12, opacity: 0.9 }}>
              {t('auth.login.brand_panel')}
            </Typography.Paragraph>
          )}
        </div>
        {/* road-line motif: dashed lime line */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            insetInline: 0,
            bottom: 0,
            borderBottom: `4px dashed ${brand.lime}`,
          }}
        />
      </aside>

      <main
        style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: narrow ? 16 : 32 }}
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <LanguageToggle />
        </div>
        <div style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
          <Card variant="borderless" style={{ width: '100%', maxWidth: 420, boxShadow: 'none' }}>
            <Typography.Title level={2}>{t('auth.login.title')}</Typography.Title>
            <Typography.Paragraph type="secondary">{t('auth.login.subtitle')}</Typography.Paragraph>
            <LoginForm
              onLogin={async (input) => {
                await login(input);
                navigate(next, { replace: true });
              }}
            />
            {HELPDESK && (
              <Typography.Link
                href={`tel:${HELPDESK}`}
                style={{ display: 'inline-block', marginTop: 16 }}
              >
                <PhoneOutlined /> {t('auth.login.helpdesk')}
              </Typography.Link>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
