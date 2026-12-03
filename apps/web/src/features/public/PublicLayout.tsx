import { Typography } from 'antd';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { LanguageToggle } from '@/components/LanguageToggle';
import { OfflineBanner } from '@/components/OfflineBanner';
import i18n, { applyLanguage, LANGUAGE_STORAGE_KEY } from '@/i18n';
import { neutral } from '@/theme';

/** True when the visitor has already chosen a language on this device. */
export function hasStoredLanguage(): boolean {
  try {
    const v = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return v === 'hi' || v === 'en';
  } catch {
    return false;
  }
}

/** Hindi by default when the browser prefers Hindi (vendors open these links from WhatsApp), else the vendor's own language; a stored choice always wins. */
export function applyDefaultLanguage(preferred?: 'en' | 'hi'): void {
  if (hasStoredLanguage()) return;
  const browserHindi = (navigator.languages?.[0] ?? navigator.language ?? '')
    .toLowerCase()
    .startsWith('hi');
  const wanted = browserHindi ? 'hi' : (preferred ?? 'en');
  if (i18n.language !== wanted) {
    void i18n.changeLanguage(wanted);
    applyLanguage(wanted);
  }
}

/**
 * Chrome for the public token pages (`/q/:token`, `/feedback/:token`): logo and language switch only.
 * No menu, no session, no staff data. Same layout whether or not the visitor is signed in.
 */
export function PublicLayout() {
  const { t } = useTranslation();
  useEffect(() => applyDefaultLanguage(), []);
  return (
    <div
      style={{
        minHeight: '100vh',
        background: neutral.grey50,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <OfflineBanner />
      <header
        style={{
          background: neutral.white,
          borderBottom: `1px solid ${neutral.grey300}`,
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <img src="/atol-logo.png" alt={t('app.name')} width={48} height={48} />
        <div className="public-lang">
          <LanguageToggle size="large" />
        </div>
      </header>
      <main style={{ flex: 1, width: '100%', maxWidth: 560, margin: '0 auto', padding: 16 }}>
        <Outlet />
      </main>
      <footer style={{ textAlign: 'center', padding: 16 }}>
        <Typography.Text type="secondary">{t('public.footer')}</Typography.Text>
      </footer>
    </div>
  );
}
