import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { AppError } from '@/api/problem';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    put: (...a: unknown[]) => put(...a),
  },
}));

import { useAuthStore } from '@/stores/authStore';
import IntegrationsPage from './IntegrationsPage';
import { buildChanges } from './IntegrationForm';
import type { IntegrationField, IntegrationStatus } from './api';

const field = (o: Partial<IntegrationField> & { name: string }): IntegrationField => ({
  type: 'text',
  secret: false,
  required: false,
  set: false,
  hint: null,
  source: null,
  editable: true,
  ...o,
});

const WA: IntegrationStatus = {
  key: 'whatsapp',
  enabled: true,
  configured: true,
  restartToApply: false,
  testNeeds: null,
  fields: [
    field({ name: 'WHATSAPP_ENABLED', type: 'bool', set: true, hint: 'true', source: 'admin' }),
    field({
      name: 'WHATSAPP_ACCESS_TOKEN',
      type: 'secret',
      secret: true,
      required: true,
      set: true,
      hint: '••••1234',
      source: 'admin',
    }),
    field({ name: 'WHATSAPP_GRAPH_VERSION', set: true, hint: 'v20.0', source: 'server' }),
    field({ name: 'WHATSAPP_FLOW_PRIVATE_KEY_PATH', editable: false }),
  ],
};
const SMS: IntegrationStatus = {
  key: 'sms',
  enabled: false,
  configured: false,
  restartToApply: false,
  testNeeds: 'mobile',
  fields: [field({ name: 'MSG91_AUTH_KEY', type: 'secret', secret: true })],
};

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

describe('IntegrationsPage (D-114)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    put.mockReset();
    get.mockResolvedValue({ data: [WA, SMS] });
  });

  it('shows status, where each value comes from, masked hints and server-only fields', async () => {
    renderPage();
    expect(await screen.findByText('••••1234')).toBeInTheDocument();
    expect(screen.getByText('v20.0')).toBeInTheDocument();
    expect(screen.getByText('Configured')).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.getAllByText('Saved here').length).toBeGreaterThan(0);
    expect(screen.getByText('Server file')).toBeInTheDocument();
    expect(screen.getByText('Server file only')).toBeInTheDocument();
    expect(screen.getByText('Access token')).toBeInTheDocument();
  });

  it('the eye asks for the password, then shows the full value with a countdown', async () => {
    post.mockResolvedValue({ data: { values: { WHATSAPP_ACCESS_TOKEN: 'EAAG-full-1234' } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Show Access token' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/enter your password/i), {
      target: { value: 'my-pass' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^show$/i }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/admin/integrations/whatsapp/reveal', {
        field: 'WHATSAPP_ACCESS_TOKEN',
        currentPassword: 'my-pass',
      }),
    );
    expect(await within(dialog).findByDisplayValue('EAAG-full-1234')).toBeInTheDocument();
    expect(within(dialog).getByRole('timer')).toBeInTheDocument();
  });

  it('SMS test needs a mobile number and shows the result', async () => {
    post.mockResolvedValue({ data: { ok: true, code: 'sent', detail: '+91 ••••• 2345' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Test SMS (MSG91)' }));
    const dialog = await screen.findByRole('dialog');
    const run = within(dialog).getByRole('button', { name: /run test/i });
    expect(run).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Mobile number'), {
      target: { value: '9845012345' },
    });
    fireEvent.click(run);
    expect(await within(dialog).findByText('Test message sent.')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/admin/integrations/sms/test', { mobile: '9845012345' });
  });

  it('edit saves only changed values with the password; a wrong password shows on the field', async () => {
    put
      .mockRejectedValueOnce(new AppError({ status: 422, code: 'REAUTH_FAILED' }))
      .mockResolvedValueOnce({ data: [WA, SMS] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit WhatsApp' }));
    const drawer = await screen.findByRole('dialog');
    fireEvent.change(within(drawer).getByDisplayValue('v20.0'), { target: { value: 'v21.0' } });
    fireEvent.change(within(drawer).getByLabelText('Your password, to confirm'), {
      target: { value: 'bad' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith('/admin/integrations/whatsapp', {
      values: { WHATSAPP_GRAPH_VERSION: 'v21.0' },
      currentPassword: 'bad',
    });
    expect(await within(drawer).findByRole('alert')).toBeInTheDocument();
    fireEvent.change(within(drawer).getByLabelText('Your password, to confirm'), {
      target: { value: 'good' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
  });

  it('an MD / Director sends the change for approval with a reason instead of a password', async () => {
    useAuthStore.setState({
      me: {
        id: 'md',
        name: 'MD',
        permissions: ['config.manage'],
        roles: [{ code: 'MD', name: 'MD', dataScope: 'COMPANY' }],
        changeApproval: ['config.manage'],
      },
      status: 'authenticated',
    } as never);
    post.mockResolvedValue({ data: { id: 'cr-1', status: 'PENDING' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit WhatsApp' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).queryByLabelText('Your password, to confirm')).not.toBeInTheDocument();
    fireEvent.change(within(drawer).getByDisplayValue('v20.0'), { target: { value: 'v21.0' } });
    fireEvent.change(within(drawer).getByLabelText('Reason for the change'), {
      target: { value: 'Meta moved the API version' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Send for approval' }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/change-requests',
        {
          kind: 'INTEGRATION_SETTINGS',
          payload: { integration: 'whatsapp', values: { WHATSAPP_GRAPH_VERSION: 'v21.0' } },
          reason: 'Meta moved the API version',
        },
        expect.anything(),
      ),
    );
    expect(put).not.toHaveBeenCalled();
    useAuthStore.setState({ me: null } as never);
  });

  it('shows an error state with retry when the call fails', async () => {
    get.mockReset();
    get.mockRejectedValueOnce(new AppError({ status: 500, code: 'INTERNAL_ERROR' }));
    renderPage();
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('buildChanges', () => {
  it('sends only changed values; empty secrets keep the saved value; "use server" clears', () => {
    const out = buildChanges(
      WA.fields,
      {
        WHATSAPP_ENABLED: true, // unchanged
        WHATSAPP_ACCESS_TOKEN: '', // keep
        WHATSAPP_GRAPH_VERSION: 'v21.0', // changed
      },
      {},
    );
    expect(out).toEqual({ WHATSAPP_GRAPH_VERSION: 'v21.0' });

    expect(
      buildChanges(
        WA.fields,
        { WHATSAPP_ENABLED: false, WHATSAPP_ACCESS_TOKEN: ' new-token ' },
        { WHATSAPP_GRAPH_VERSION: true },
      ),
    ).toEqual({
      WHATSAPP_ENABLED: 'false',
      WHATSAPP_ACCESS_TOKEN: 'new-token',
      WHATSAPP_GRAPH_VERSION: null,
    });
  });
});
