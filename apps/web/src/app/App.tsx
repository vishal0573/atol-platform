import { QueryClientProvider } from '@tanstack/react-query';
import { App as AntdApp, ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import hiIN from 'antd/locale/hi_IN';
import { useMemo, useState } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router-dom';
import { createQueryClient } from '@/api/queryClient';
import { ErrorState } from '@/components/ErrorState';
import { reportBoundaryError } from '@/lib/sentry';
import { useUiStore } from '@/stores/uiStore';
import { atolTheme } from '@/theme';
import { NotifyBridge } from './notify';
import { createRouter } from './router';

export function App() {
  const { i18n } = useTranslation();
  const density = useUiStore((s) => s.density);
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(createRouter);
  const lang = i18n.language === 'hi' ? 'hi' : 'en';
  const theme = useMemo(() => atolTheme(lang, density), [lang, density]);

  return (
    <ErrorBoundary
      onError={reportBoundaryError}
      fallbackRender={({ error }) => (
        <ErrorState error={error} onRetry={() => window.location.reload()} />
      )}
    >
      <ConfigProvider theme={theme} locale={lang === 'hi' ? hiIN : enUS}>
        <AntdApp>
          <NotifyBridge />
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        </AntdApp>
      </ConfigProvider>
    </ErrorBoundary>
  );
}
