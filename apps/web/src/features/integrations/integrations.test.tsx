import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { AppError } from '@/api/problem';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import IntegrationsPage from './IntegrationsPage';

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AntdApp>
        <IntegrationsPage />
      </AntdApp>
    </QueryClientProvider>,
  );

describe('IntegrationsPage', () => {
  beforeEach(() => get.mockReset());

  it('shows status tags, masked hints and the settings-file note, with no reveal control', async () => {
    get.mockResolvedValue({
      data: [
        {
          key: 'whatsapp',
          enabled: true,
          configured: true,
          fields: [
            { name: 'WHATSAPP_ACCESS_TOKEN', secret: true, set: true, hint: '••••1234' },
            { name: 'WHATSAPP_GRAPH_VERSION', secret: false, set: true, hint: 'v20.0' },
          ],
        },
        { key: 'sms', enabled: false, configured: false, fields: [] },
        { key: 'maps', enabled: true, configured: false, fields: [] },
      ],
    });
    renderPage();
    expect(await screen.findByText('••••1234')).toBeInTheDocument();
    expect(screen.getByText('v20.0')).toBeInTheDocument();
    expect(screen.getByText('Configured')).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.getByText('Not configured')).toBeInTheDocument();
    expect(screen.getByText(/Keys are changed in the server settings file/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /show/i })).not.toBeInTheDocument();
  });

  it('shows an error state with retry when the call fails', async () => {
    get.mockRejectedValueOnce(new AppError({ status: 500, code: 'INTERNAL_ERROR' }));
    renderPage();
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});
