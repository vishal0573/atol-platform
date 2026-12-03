import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('@/features/enquiries/live', () => ({
  useLiveEvents: () => ({ connected: true }),
}));

import { AppError } from '@/api/problem';
import type { Conversation, Template } from './api';
import { TemplatePicker } from './TemplatePicker';
import { Thread } from './Thread';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions }, status: 'authenticated' });

const conv = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'c1',
  contactPhone: '919811100001',
  status: 'ASSIGNED',
  unreadCount: 0,
  lastMessageAt: '2026-12-03T10:00:00Z',
  lastInboundAt: '2026-12-03T10:00:00Z',
  windowOpen: true,
  windowExpiresAt: '2026-12-04T10:00:00Z',
  windowRemainingSec: 3600,
  firstResponseDueAt: null,
  replyOverdue: false,
  vendor: { id: 'v1', firm: 'Maa Durga Logistics', type: 'BROKER', language: 'EN' },
  vendorContact: null,
  unknownContact: false,
  assignedTo: null,
  branch: { id: 'b1', name: 'Mumbai' },
  linkedEnquiry: null,
  linkedPlacement: null,
  lastMessage: null,
  ...over,
});

const tpl = (over: Partial<Template>): Template => ({
  id: 't-ok',
  code: 'reply_overdue',
  language: 'EN',
  category: 'UTILITY',
  body: 'Hello {{name}}, please reply.',
  variables: ['name'],
  waTemplateName: null,
  providerStatus: 'APPROVED',
  providerCategory: null,
  rejectionReason: null,
  buttons: null,
  isActive: true,
  sendable: true,
  categoryMismatch: false,
  ...over,
});

const TEMPLATES = [
  tpl({}),
  tpl({ id: 't-draft', code: 'draft_one', providerStatus: 'DRAFT', sendable: false }),
];

function mockApi() {
  get.mockImplementation((url: string) => {
    if (url === '/wa/conversations/c1')
      return Promise.resolve({ data: conv({ windowOpen: true }) });
    if (url === '/wa/conversations/c1/messages')
      return Promise.resolve({ data: { data: [], meta: { nextCursor: null, limit: 40 } } });
    if (url === '/quick-replies') return Promise.resolve({ data: { data: [] } });
    if (url === '/message-templates')
      return Promise.resolve({
        data: { data: TEMPLATES, meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 } },
      });
    return Promise.resolve({ data: {} });
  });
  post.mockImplementation((url: string) => {
    if (url.endsWith('/preview'))
      return Promise.resolve({
        data: {
          body: 'Hello Rahul, please reply.',
          missing: [],
          variables: ['name'],
          status: 'APPROVED',
          sendable: true,
        },
      });
    return Promise.resolve({ data: {} });
  });
}

function renderIn(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/', element: <AntdApp>{ui}</AntdApp> }]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['wa.inbox', 'wa.reply']);
  mockApi();
});

describe('inbox reply', () => {
  it('on 422 WA_WINDOW_CLOSED offers the approved template picker with a preview', async () => {
    post.mockImplementation((url: string) => {
      if (url === '/wa/conversations/c1/messages')
        return Promise.reject(
          new AppError({
            status: 422,
            code: 'WA_WINDOW_CLOSED',
            params: { templateRequired: true },
          }),
        );
      return Promise.resolve({
        data: {
          body: 'Hello Rahul, please reply.',
          missing: [],
          variables: ['name'],
          status: 'APPROVED',
          sendable: true,
        },
      });
    });
    renderIn(<Thread id="c1" />);
    const box = await screen.findByPlaceholderText(/Type your reply/);
    await userEvent.type(box, 'Hi there');
    await userEvent.click(screen.getByRole('button', { name: /^(\S+ )?Send$/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Send an approved template')).toBeInTheDocument();
    const sent = post.mock.calls.find((c) => c[0] === '/wa/conversations/c1/messages');
    expect(sent?.[1]).toEqual({ text: 'Hi there' });
    expect(sent?.[2].headers['Idempotency-Key']).toBeTruthy();
  });
});

describe('TemplatePicker', () => {
  it('lists unapproved templates disabled with the reason, and only sends an approved, filled one', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined);
    renderIn(<TemplatePicker language="EN" onSend={onSend} onClose={() => undefined} />);
    const dialog = await screen.findByRole('dialog');
    const send = within(dialog).getByRole('button', { name: /Send template/ });
    expect(send).toBeDisabled();
    await userEvent.click(await within(dialog).findByRole('combobox'));
    const draft = await screen.findByText(/draft_one - not approved/);
    expect(draft.closest('.ant-select-item-option')).toHaveClass('ant-select-item-option-disabled');
    await userEvent.click(screen.getAllByText('reply_overdue').at(-1) as HTMLElement);
    // approved but the value is empty: still not sendable
    expect(send).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'name' }), 'Rahul');
    await waitFor(() => expect(send).toBeEnabled());
    await waitFor(() =>
      expect(screen.getByTestId('template-preview')).toHaveTextContent(
        'Hello Rahul, please reply.',
      ),
    );
    await userEvent.click(send);
    await waitFor(() => expect(onSend).toHaveBeenCalledWith('reply_overdue', { name: 'Rahul' }));
  });
});
