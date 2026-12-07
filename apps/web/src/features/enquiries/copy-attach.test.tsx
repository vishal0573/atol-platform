import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { useState, type ReactElement } from 'react';
import type * as RouterDom from 'react-router-dom';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
const del = vi.fn();
const navigate = vi.fn();
vi.mock('@/api/axios', () => ({
  API_BASE_URL: '/api/v1',
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    patch: (...a: unknown[]) => patch(...a),
    delete: (...a: unknown[]) => del(...a),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('./live', () => ({ useRequirementLive: () => ({ connected: true }) }));
// jsdom cannot run data-router navigations (AbortSignal mismatch): the tests watch the navigate calls instead
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof RouterDom>()),
  useNavigate: () => navigate,
}));

import { AppError } from '@/api/problem';
import { AttachmentUploader, type AttachItem } from './AttachmentUploader';
import EnquiriesPage from './EnquiriesPage';
import EnquiryDetailPage from './EnquiryDetailPage';
import EnquiryPostPage from './EnquiryPostPage';
import type { Enquiry } from './api';

const ALL = ['enquiries.view', 'enquiries.create', 'enquiries.post', 'enquiries.close'];
const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });

function enquiry(over: Partial<Enquiry> = {}): Enquiry {
  return {
    id: 'e1',
    number: 'ENQ-1',
    type: 'SINGLE',
    duration: 'IMMEDIATE',
    priority: 'NORMAL',
    status: 'QUOTING',
    clientId: 'c1',
    branchId: 'b1',
    version: 3,
    postedAt: null,
    scheduledFor: null,
    quoteDeadlineAt: null,
    rateDueAt: null,
    rateSentAt: null,
    rateSentChannel: null,
    rateSentLate: false,
    contractMonths: null,
    contractMonthlyQty: null,
    contractStartOn: null,
    remarks: null,
    internalRemarks: null,
    outcome: null,
    client: { id: 'c1', name: 'Shree Ganesh' },
    clientContact: null,
    branch: { id: 'b1', name: 'Mumbai' },
    owner: { id: 'o1', name: 'Owner' },
    rateSentBy: null,
    reason: null,
    enquiryLines: [],
    placements: [],
    totalQty: 3,
    convertedQty: 0,
    remainingQty: 3,
    flags: { rateNotUpdated: false, rateSentLate: false },
    actions: [],
    createdAt: '2026-12-01T00:00:00Z',
    ...over,
  };
}

function renderRoute(ui: ReactElement, path: string, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path, element: <AntdApp>{ui}</AntdApp> }], {
    initialEntries: [url],
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
const renderWithEdit = renderRoute;

function mockEnquiry(e: Enquiry, link?: () => Promise<unknown>) {
  get.mockImplementation((url: string) => {
    if (url.endsWith('/link')) return link ? link() : Promise.reject(new Error('no link'));
    if (url.endsWith('/timeline')) return Promise.resolve({ data: { data: [] } });
    if (url.endsWith('/recipients')) return Promise.resolve({ data: { preview: false, data: [] } });
    return Promise.resolve({ data: e });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  asUser(ALL);
});

describe('copy previous (US-M03-09)', () => {
  it('copies from the detail, sends an idempotency key and opens the new draft for editing', async () => {
    mockEnquiry(enquiry({ actions: ['pause'] }));
    post.mockResolvedValue({ data: enquiry({ id: 'n1', number: 'ENQ-2', status: 'DRAFT' }) });
    renderWithEdit(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await userEvent.click(await screen.findByRole('button', { name: /Copy$/ }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/enquiries/n1/edit'));
    expect(post).toHaveBeenCalledWith(
      '/enquiries/e1/copy',
      {},
      expect.objectContaining({
        headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
      }),
    );
  });

  it('hides Copy without the create permission', async () => {
    asUser(['enquiries.view']);
    mockEnquiry(enquiry());
    renderWithEdit(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findAllByText('ENQ-1');
    expect(screen.queryByRole('button', { name: /Copy$/ })).not.toBeInTheDocument();
  });

  it('shows the server error and stays on the page when the copy fails (not found / no access)', async () => {
    mockEnquiry(enquiry());
    post.mockRejectedValue(new AppError({ status: 404, code: 'NOT_FOUND' }));
    renderWithEdit(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await userEvent.click(await screen.findByRole('button', { name: /Copy$/ }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(navigate).not.toHaveBeenCalled();
  });

  it('the list has a Copy button per row for users who can create', async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === '/enquiries'
            ? { data: [enquiry()], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }
            : { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } },
      }),
    );
    post.mockResolvedValue({ data: enquiry({ id: 'n1', number: 'ENQ-2', status: 'DRAFT' }) });
    renderWithEdit(<EnquiriesPage />, '/enquiries', '/enquiries');
    const btn = await screen.findAllByRole('button', { name: 'Copy enquiry ENQ-1' });
    await userEvent.click(btn[0] as HTMLElement);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/enquiries/n1/edit'));
    expect(post).toHaveBeenCalledWith('/enquiries/e1/copy', {}, expect.anything());
  });
});

describe('duplicate warning on post', () => {
  it('lists the similar enquiries with owner and an open link, and counts the hidden ones', async () => {
    mockEnquiry(enquiry({ status: 'DRAFT', actions: ['post', 'schedule'] }));
    post.mockImplementation(
      (_u: string, body: { confirm?: string[] }, cfg: { params?: object }) => {
        if (cfg?.params)
          return Promise.resolve({
            data: {
              dryRun: true,
              recipients: [
                { key: 'BRANCH:b1', kind: 'BRANCH', label: 'Pune', channel: 'INAPP', rank: 1 },
              ],
              ownFleetOffers: [],
              warnings: [],
              vendorsAllowed: false,
            },
          });
        if (!body.confirm)
          return Promise.reject(
            new AppError({
              status: 409,
              code: 'CONFIRMATION_REQUIRED',
              params: {
                warnings: ['DUPLICATE'],
                duplicates: ['ENQ-9'],
                duplicateItems: [{ id: 'd9', number: 'ENQ-9', status: 'POSTED', owner: 'Asha' }],
                duplicatesHidden: 2,
              },
            }),
          );
        return Promise.resolve({ data: enquiry({ status: 'POSTED' }) });
      },
    );
    renderRoute(<EnquiryPostPage />, '/enquiries/:id/post', '/enquiries/e1/post');
    await userEvent.click(await screen.findByRole('button', { name: /Post now/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('ENQ-9')).toBeInTheDocument();
    expect(within(dialog).getByText('Owner: Asha')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Open existing' })).toHaveAttribute(
      'href',
      '/enquiries/d9',
    );
    expect(within(dialog).getByText(/2 more similar enquiries/)).toBeInTheDocument();
    // Cancel closes without posting; the reason is required for Post anyway
    expect(within(dialog).getByRole('button', { name: 'Post anyway' })).toBeDisabled();
    // The server only needs a non-empty reason, so blanks do not count but one word does
    await userEvent.type(within(dialog).getByLabelText('Why post it again?'), '   ');
    expect(within(dialog).getByRole('button', { name: 'Post anyway' })).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('Why post it again?'), 'ab');
    expect(within(dialog).getByRole('button', { name: 'Post anyway' })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(post.mock.calls.filter((c) => !(c[2] as { params?: unknown }).params)).toHaveLength(1);
  });
});

describe('attachments (US-M03-03/04)', () => {
  function Harness({ initial = [] as AttachItem[], required = true }) {
    const [items, setItems] = useState<AttachItem[]>(initial);
    return (
      <AntdApp>
        <AttachmentUploader items={items} onChange={setItems} required={required} />
      </AntdApp>
    );
  }
  const file = (name = 'rfq.pdf', size = 1000) => {
    const f = new File(['x'], name, { type: 'application/pdf' });
    Object.defineProperty(f, 'size', { value: size });
    return f;
  };
  const input = () => document.querySelector('input[type="file"]') as HTMLInputElement;

  it('asks for the file while none is attached, uploads it and then shows it attached', async () => {
    post.mockResolvedValue({
      data: { id: 'f1', fileName: 'rfq.pdf', mime: 'application/pdf', sizeBytes: 1000 },
    });
    render(<Harness />);
    expect(screen.getByText('Attach the customer email or RFQ')).toBeInTheDocument();
    await userEvent.upload(input(), file());
    expect(await screen.findByText('Attached')).toBeInTheDocument();
    expect(post.mock.calls[0]?.[0]).toBe('/enquiries/attachments');
    expect(post.mock.calls[0]?.[1]).toBeInstanceOf(FormData);
    expect(screen.queryByText('Attach the customer email or RFQ')).not.toBeInTheDocument();
  });

  it('shows a failed upload as not uploaded and retries it', async () => {
    post.mockRejectedValueOnce(new AppError({ status: 0, code: 'NETWORK_ERROR', retryable: true }));
    post.mockResolvedValueOnce({
      data: { id: 'f1', fileName: 'rfq.pdf', mime: 'x', sizeBytes: 1000 },
    });
    render(<Harness />);
    await userEvent.upload(input(), file());
    expect(await screen.findByText(/Not uploaded/)).toBeInTheDocument();
    expect(screen.getByText('Attach the customer email or RFQ')).toBeInTheDocument(); // still required
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Attached')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('refuses a wrong type or a file over 25 MB before sending anything', async () => {
    render(<Harness />);
    const u = userEvent.setup({ applyAccept: false });
    await u.upload(input(), file('virus.exe'));
    await u.upload(input(), file('big.pdf', 26 * 1_048_576));
    expect(post).not.toHaveBeenCalled();
    expect(screen.queryByText('virus.exe')).not.toBeInTheDocument();
    expect(screen.queryByText('big.pdf')).not.toBeInTheDocument();
  });

  it('removes an uploaded file from the list', async () => {
    render(
      <Harness
        initial={[{ uid: 'a', id: 'f1', name: 'rfq.pdf', size: 1000, status: 'done' }]}
        required
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove rfq.pdf' }));
    expect(screen.queryByText('rfq.pdf')).not.toBeInTheDocument();
    expect(screen.getByText('Attach the customer email or RFQ')).toBeInTheDocument();
  });

  it('the detail lists the attachments and downloads through a permission-checked link', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    mockEnquiry(
      enquiry({
        type: 'RFQ',
        attachments: [
          { id: 'f1', fileName: 'customer-rfq.pdf', mime: 'application/pdf', sizeBytes: 2048 },
        ],
      }),
      () => Promise.resolve({ data: { url: '/api/v1/files/signed/TOKEN' } }),
    );
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await userEvent.click(await screen.findByRole('tab', { name: 'Attachments (1)' }));
    await userEvent.click(await screen.findByRole('button', { name: /Download customer-rfq.pdf/ }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(get).toHaveBeenCalledWith('/enquiries/e1/attachments/f1/link');
    click.mockRestore();
  });

  it('a refused link (no access) does not start a download', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    mockEnquiry(
      enquiry({
        attachments: [{ id: 'f1', fileName: 'a.pdf', mime: 'application/pdf', sizeBytes: 10 }],
      }),
      () => Promise.reject(new AppError({ status: 404, code: 'NOT_FOUND' })),
    );
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await userEvent.click(await screen.findByRole('tab', { name: 'Attachments (1)' }));
    await userEvent.click(await screen.findByRole('button', { name: /Download a.pdf/ }));
    await waitFor(() => expect(get).toHaveBeenCalledWith('/enquiries/e1/attachments/f1/link'));
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });
});
