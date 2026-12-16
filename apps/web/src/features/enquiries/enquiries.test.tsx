import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import dayjs from 'dayjs';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { renderScreen } from '@/test/render';

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    patch: (...a: unknown[]) => patch(...a),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('./live', () => ({ useRequirementLive: () => ({ connected: true }) }));

import { AppError } from '@/api/problem';
import EnquiryDetailPage from './EnquiryDetailPage';
import EnquiryFormPage from './EnquiryFormPage';
import EnquiryPostPage from './EnquiryPostPage';
import { matchVehicleType, readPrefillState } from './prefill';
import { enquirySchema, defaultsFor, emptyLine, type EnquiryFormValues } from './schemas';
import { RecipientReview } from './RecipientReview';
import type { Enquiry } from './api';

const asUser = (permissions: string[], fieldGroups: string[] = []) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups },
    status: 'authenticated',
  });

const ALL = [
  'enquiries.view',
  'enquiries.create',
  'enquiries.post',
  'enquiries.close',
  'enquiries.rate_sent',
  'enquiries.convert',
  'placements.create',
];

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
    enquiryLines: [
      {
        id: 'l1',
        lineNo: 1,
        routeId: 'r1',
        vehicleTypeId: 'v1',
        qty: 3,
        material: null,
        weightT: null,
        loadType: 'FTL',
        cargoClass: 'STANDARD',
        cargoLengthFt: null,
        cargoWidthFt: null,
        cargoHeightFt: null,
        loadingAt: null,
        specialNeeds: null,
        route: {
          id: 'r1',
          origin: { id: 'a', name: 'Mumbai' },
          destination: { id: 'b', name: 'Pune' },
        },
        vehicleType: { id: 'v1', name: '14ft', category: 'OPEN' },
        convertedQty: 1,
        remainingQty: 2,
      },
    ],
    placements: [],
    totalQty: 3,
    convertedQty: 1,
    remainingQty: 2,
    flags: { rateNotUpdated: false, rateSentLate: false },
    actions: [],
    createdAt: '2026-12-01T00:00:00Z',
    ...over,
  };
}

function renderRoute(ui: ReactElement, path: string, url: string, state?: unknown) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path, element: <AntdApp>{ui}</AntdApp> }], {
    initialEntries: [
      {
        pathname: url.split('?')[0] as string,
        search: url.split('?')[1] ? `?${url.split('?')[1]}` : '',
        state,
      },
    ],
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function mockEnquiry(e: Enquiry) {
  get.mockImplementation((url: string) => {
    if (url.endsWith('/timeline')) return Promise.resolve({ data: { data: [] } });
    if (url.endsWith('/recipients')) return Promise.resolve({ data: { preview: false, data: [] } });
    return Promise.resolve({ data: e });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  asUser(ALL);
});

describe('enquiry schema per type', () => {
  const base = (type: EnquiryFormValues['type']): EnquiryFormValues => ({
    ...defaultsFor(type),
    clientId: 'c1',
  });
  const line = (over: object = {}) => ({
    ...emptyLine(),
    route: { originId: 'a', destinationId: 'b', routeId: 'r1' },
    vehicleTypeId: 'v1',
    qty: 1,
    loadingAt: dayjs().add(2, 'day').toISOString(),
    ...over,
  });
  const messages = (v: EnquiryFormValues) => {
    const r = enquirySchema.safeParse(v);
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}:${i.message}`);
  };

  it('SINGLE needs a route, vehicle and loading time, and only one vehicle', () => {
    expect(messages({ ...base('SINGLE'), lines: [emptyLine()] })).toEqual(
      expect.arrayContaining([
        'lines.0.route:val.required',
        'lines.0.vehicleTypeId:val.select_required',
        'lines.0.loadingAt:val.required',
      ]),
    );
    expect(messages({ ...base('SINGLE'), lines: [line({ qty: 2 })] })).toContain(
      'lines.0.qty:enq.val.single_qty_too_high',
    );
    expect(messages({ ...base('SINGLE'), lines: [line()] })).toEqual([]);
  });

  it('MULTIPLE needs at least one line and checks each quantity', () => {
    expect(messages({ ...base('MULTIPLE'), lines: [] })).toContain('lines:enq.val.lines_required');
    expect(messages({ ...base('MULTIPLE'), lines: [line({ qty: 0 })] }).join()).toContain(
      'lines.0.qty',
    );
    expect(messages({ ...base('MULTIPLE'), lines: [line({ qty: 5 }), line({ qty: 3 })] })).toEqual(
      [],
    );
  });

  it('RFQ is valid with no lanes; a half-filled lane is not', () => {
    expect(messages({ ...base('RFQ'), lines: [] })).toEqual([]);
    expect(
      messages({ ...base('RFQ'), lines: [{ ...emptyLine(), route: { originId: 'a' } }] }),
    ).toContain('lines.0.route:val.required');
  });

  it('CONTRACT needs months, monthly vehicles and a start date', () => {
    expect(messages({ ...base('CONTRACT'), duration: 'CUSTOM', contract: {} })).toEqual(
      expect.arrayContaining(['contract.months:enq.val.months', 'contract.startOn:val.required']),
    );
    expect(
      messages({
        ...base('CONTRACT'),
        contract: { monthlyQty: 20, startOn: dayjs().add(5, 'day').format('YYYY-MM-DD') },
      }),
    ).toEqual([]);
  });
});

describe('EnquiryFormPage', () => {
  it('shows required errors in English and does not call the API', async () => {
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } },
    });
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new?type=SINGLE');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Save and choose who gets it' }),
    );
    expect((await screen.findAllByText('This field is required.')).length).toBeGreaterThan(0);
    expect(post).not.toHaveBeenCalled();
  });

  it('hides the target rate input without the client_rate field group', async () => {
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } },
    });
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new?type=SINGLE');
    await screen.findByText('Route 1');
    expect(screen.queryByText('Client target rate (per vehicle)')).not.toBeInTheDocument();
  });

  it('shows the target rate input with the client_rate field group', async () => {
    asUser(ALL, ['client_rate']);
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } },
    });
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new?type=SINGLE');
    expect(await screen.findByText('Client target rate (per vehicle)')).toBeInTheDocument();
  });

  it('RFQ shows the attachment note and the no-brokers banner', async () => {
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } },
    });
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new?type=RFQ');
    expect(
      await screen.findByText(/must be attached before the enquiry can be posted/),
    ).toBeInTheDocument();
    expect(screen.getByText(/not sent to brokers/i)).toBeInTheDocument();
  });
});

describe('EnquiryFormPage email prefill', () => {
  const page = (rows: unknown[]) => ({
    data: { data: rows, meta: { page: 1, pageSize: 20, total: rows.length, totalPages: 1 } },
  });
  const loc = (id: string, name: string) => ({ id, name, state: 'MH', aliases: [] });
  const state = {
    emailThreadId: 't1',
    client: null,
    prefill: {
      type: 'SINGLE',
      priority: 'URGENT',
      customerName: 'Acme Logistics',
      lines: [
        {
          originText: 'Mumbai',
          destinationText: 'Delhi',
          routeId: null,
          vehicleTypeId: null,
          vehicleTypeText: '32 ft mxl',
          qty: 1,
          loadingAt: dayjs().add(2, 'day').toISOString(),
        },
      ],
    },
  };
  beforeEach(() => {
    get.mockImplementation((url: string, cfg?: { params?: { q?: string } }) => {
      if (url === '/lookups/vehicle-types')
        return Promise.resolve(page([{ id: 'v1', category: 'OPEN', name: '32 FT MXL' }]));
      if (url === '/lookups/locations')
        return Promise.resolve(
          page(
            cfg?.params?.q === 'Mumbai'
              ? [loc('l1', 'Mumbai')]
              : cfg?.params?.q === 'Delhi'
                ? [loc('l2', 'Delhi')]
                : [loc('l1', 'Mumbai'), loc('l2', 'Delhi')],
          ),
        );
      if (url.endsWith('/contacts')) return Promise.resolve({ data: [] });
      if (url === '/clients') return Promise.resolve(page([{ id: 'c9', name: 'Acme Logistics' }]));
      if (url === '/lookups/routes')
        return Promise.resolve(page([{ id: 'r1', distanceKm: 1400, origin: {}, destination: {} }]));
      return Promise.resolve(page([]));
    });
  });

  it('shows the check-me hint and fills the matched fields as suggestions', async () => {
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new', state);
    expect(await screen.findByTestId('prefill-hint')).toHaveTextContent(
      'Prefilled from the email, please check every field before saving.',
    );
    expect(await screen.findByText('32 FT MXL')).toBeInTheDocument();
    expect(await screen.findByText('Acme Logistics')).toBeInTheDocument();
    expect(await screen.findByText('Mumbai, MH')).toBeInTheDocument();
  });

  it('saves through the thread create-enquiry path with an Idempotency-Key', async () => {
    post.mockResolvedValue({ data: { id: 'e9', number: 'ENQ-9' } });
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new', state);
    await screen.findByText('Route found, 1400 km');
    await screen.findByText('Mumbai, MH');
    await screen.findByText('32 FT MXL');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Save and choose who gets it' }),
    );
    await waitFor(() =>
      expect(post.mock.calls.some((c) => String(c[0]).includes('create-enquiry'))).toBe(true),
    );
    const call = post.mock.calls.find((c) =>
      String(c[0]).includes('create-enquiry'),
    ) as unknown as [string, Record<string, unknown>, { headers: Record<string, string> }];
    const [url, body, cfg] = call;
    expect(url).toBe('/email/threads/t1/create-enquiry');
    expect(body).toMatchObject({ clientId: 'c9', priority: 'URGENT' });
    expect(cfg.headers['Idempotency-Key']).toBeTruthy();
  });

  it('normal create when there is no email state', async () => {
    renderRoute(<EnquiryFormPage />, '/enquiries/new', '/enquiries/new?type=SINGLE');
    await screen.findByText('Route 1');
    expect(screen.queryByTestId('prefill-hint')).not.toBeInTheDocument();
  });
});

describe('prefill helpers', () => {
  it('matches a vehicle type by name ignoring case and spacing', () => {
    const types = [
      { id: 'a', category: 'OPEN', name: '32 FT MXL' },
      { id: 'b', category: 'OPEN', name: '20 FT' },
    ];
    expect(matchVehicleType('32ft mxl', types)).toBe('a');
    expect(matchVehicleType('truck', types)).toBeUndefined();
    expect(readPrefillState({ foo: 1 })).toBeNull();
  });
});

describe('EnquiryDetailPage actions follow actions[]', () => {
  const labels = () =>
    within(screen.getByTestId('enquiry-actions'))
      .getAllByRole('button')
      .map((b) => b.textContent?.trim())
      .filter((t) => t !== 'Copy'); // Copy is always offered to users who can create; not a lifecycle action

  it('QUOTING: pause, extend, rate sent, convert and cancel only', async () => {
    mockEnquiry(
      enquiry({ actions: ['pause', 'review', 'mark_rate_sent', 'rate_overdue', 'cancel'] }),
    );
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByTestId('enquiry-actions');
    expect(labels()).toEqual(['Rate sent to client', 'Pause', 'Extend deadline', 'Cancel enquiry']);
  });

  it('PAUSED: resume and cancel, no pause or extend', async () => {
    mockEnquiry(enquiry({ status: 'PAUSED', actions: ['resume', 'cancel'] }));
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByTestId('enquiry-actions');
    expect(labels()).toEqual(['Resume', 'Cancel enquiry']);
  });

  it('CLOSED_LOST: only reopen', async () => {
    mockEnquiry(enquiry({ status: 'CLOSED_LOST', actions: ['reopen'] }));
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByTestId('enquiry-actions');
    expect(labels()).toEqual(['Reopen']);
  });

  it('RATE_SENT: convert and close', async () => {
    mockEnquiry(
      enquiry({ status: 'RATE_SENT_TO_CLIENT', actions: ['convert', 'close_won', 'close_lost'] }),
    );
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByTestId('enquiry-actions');
    expect(labels()).toEqual(['Convert to placement', 'Close']);
  });

  it('hides actions the user has no permission for', async () => {
    asUser(['enquiries.view']);
    mockEnquiry(enquiry({ actions: ['pause', 'mark_rate_sent', 'cancel'] }));
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByText('Shree Ganesh');
    expect(screen.queryByTestId('enquiry-actions')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Pause|Cancel|Rate sent/ }),
    ).not.toBeInTheDocument();
  });

  it('Copy and Edit follow enquiries.create; Post follows enquiries.post', async () => {
    // a Branch Manager: posts but cannot create
    asUser(['enquiries.view', 'enquiries.post']);
    mockEnquiry(enquiry({ status: 'DRAFT', actions: ['post', 'cancel'] }));
    const first = renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByTestId('enquiry-actions');
    expect(screen.getByRole('button', { name: /Review and post/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit details/ })).not.toBeInTheDocument();
    first.unmount();
    // can create, cannot post
    asUser(['enquiries.view', 'enquiries.create']);
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByTestId('enquiry-actions');
    expect(screen.getByRole('button', { name: /Copy/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit details/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Review and post/ })).not.toBeInTheDocument();
  });

  it('shows the rate-not-updated badge and message', async () => {
    mockEnquiry(
      enquiry({
        status: 'RATE_NOT_UPDATED',
        flags: { rateNotUpdated: true, rateSentLate: false },
        actions: ['mark_rate_sent', 'close_lost'],
      }),
    );
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    expect(
      await screen.findByText(/Rate not updated: the rate has not been sent/),
    ).toBeInTheDocument();
  });

  it('does not render the client rate when the server removed it (masked)', async () => {
    mockEnquiry(enquiry({ actions: [] }));
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await screen.findByText('Shree Ganesh');
    expect(screen.queryByText('Rate to client')).not.toBeInTheDocument();
  });

  it('renders the client rate in Indian format when the server sent it', async () => {
    asUser(ALL, ['client_rate']);
    mockEnquiry(enquiry({ clientRatePaise: 12500000, actions: [] }));
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    expect(await screen.findByText('₹1,25,000')).toBeInTheDocument();
  });

  it('pause requires a reason code and sends the version with an Idempotency-Key', async () => {
    mockEnquiry(enquiry({ actions: ['pause', 'cancel'] }));
    get.mockImplementation((url: string) => {
      if (url === '/lookups/reason-codes')
        return Promise.resolve({
          data: {
            data: [
              {
                id: 'rc1',
                type: 'PAUSE',
                code: 'X',
                name: 'Waiting for the client',
                nameHi: null,
              },
            ],
            meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
          },
        });
      if (url.endsWith('/timeline')) return Promise.resolve({ data: { data: [] } });
      if (url.endsWith('/recipients'))
        return Promise.resolve({ data: { preview: false, data: [] } });
      return Promise.resolve({ data: enquiry({ actions: ['pause', 'cancel'] }) });
    });
    post.mockResolvedValue({ data: {} });
    renderRoute(<EnquiryDetailPage />, '/enquiries/:id', '/enquiries/e1');
    await userEvent.click(await screen.findByRole('button', { name: /Pause$/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog)
        .getAllByRole('button', { name: /Pause$/ })
        .at(-1) as HTMLElement,
    );
    expect(await within(dialog).findByText('Please choose one.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('combobox'));
    await userEvent.click(await screen.findByText('Waiting for the client'));
    await userEvent.click(
      within(dialog)
        .getAllByRole('button', { name: /Pause$/ })
        .at(-1) as HTMLElement,
    );
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body, config] = post.mock.calls[0] as [
      string,
      { version: number; reasonCodeId: string },
      { headers: Record<string, string> },
    ];
    expect(url).toBe('/enquiries/e1/pause');
    expect(body).toMatchObject({ version: 3, reasonCodeId: 'rc1' });
    expect(config.headers['Idempotency-Key']).toMatch(/[0-9a-f-]{36}/);
    expect(config.headers['If-Match']).toBe('3');
  });
});

describe('RecipientReview', () => {
  const preview = {
    recipients: [
      { key: 'BRANCH:b1', kind: 'BRANCH' as const, label: 'Mumbai', channel: 'INAPP', rank: 1 },
      {
        key: 'VENDOR:v1',
        kind: 'VENDOR' as const,
        label: 'Maa Durga Logistics',
        channel: 'PUSH',
        rank: 2,
        source: 'BROKER',
        matchTrace: { reasons: ['ROUTE'], approved: true },
      },
      {
        key: 'VENDOR:v2',
        kind: 'VENDOR' as const,
        label: 'Jai Bhawani',
        channel: 'WHATSAPP',
        rank: 3,
        source: 'OWNER',
        matchTrace: { reasons: ['ORIGIN_REGION'] },
      },
    ],
    ownFleetOffers: [],
    warnings: ['NO_VENDOR_MATCH'],
    vendorsAllowed: true,
  };

  it('shows source and match reasons, and lets a recipient be removed and restored', async () => {
    const onToggle = vi.fn();
    const { rerender } = renderScreen(
      <RecipientReview preview={preview} removed={new Set()} onToggle={onToggle} />,
    );
    expect(screen.getByText('Maa Durga Logistics')).toBeInTheDocument();
    expect(screen.getByText('Runs this route')).toBeInTheDocument();
    expect(screen.getByText('Lorry owner')).toBeInTheDocument();
    expect(screen.getByTestId('recipient-count')).toHaveTextContent(
      '3 will receive this. 0 removed.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove Jai Bhawani' }));
    expect(onToggle).toHaveBeenCalledWith('VENDOR:v2');
    rerender(
      <RecipientReview preview={preview} removed={new Set(['VENDOR:v2'])} onToggle={onToggle} />,
    );
    expect(screen.getByRole('button', { name: 'Put Jai Bhawani back' })).toBeInTheDocument();
  });
});

describe('EnquiryPostPage', () => {
  const previewBody = {
    dryRun: true,
    recipients: [
      { key: 'BRANCH:b1', kind: 'BRANCH', label: 'Mumbai', channel: 'INAPP', rank: 1 },
      {
        key: 'VENDOR:v1',
        kind: 'VENDOR',
        label: 'Maa Durga Logistics',
        channel: 'PUSH',
        rank: 2,
        source: 'BROKER',
      },
    ],
    ownFleetOffers: [],
    warnings: [],
    vendorsAllowed: true,
  };

  it('sends the removed recipient keys when posting, and asks to confirm a duplicate', async () => {
    mockEnquiry(enquiry({ status: 'DRAFT', actions: ['post', 'schedule', 'cancel'] }));
    post.mockImplementation(
      (
        _url: string,
        body: { removeRecipientKeys?: string[]; confirm?: string[] },
        cfg: { params?: { dryRun?: boolean } },
      ) => {
        if (cfg?.params?.dryRun) return Promise.resolve({ data: previewBody });
        if (!body.confirm)
          return Promise.reject(
            new AppError({
              status: 409,
              code: 'CONFIRMATION_REQUIRED',
              params: { warnings: ['DUPLICATE'], duplicates: ['ENQ-0'] },
            }),
          );
        return Promise.resolve({ data: enquiry({ status: 'POSTED' }) });
      },
    );
    renderRoute(<EnquiryPostPage />, '/enquiries/:id/post', '/enquiries/e1/post');
    await screen.findByText('Maa Durga Logistics');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Maa Durga Logistics' }));
    expect(screen.getByTestId('recipient-count')).toHaveTextContent(
      '1 will receive this. 1 removed.',
    );
    await userEvent.click(screen.getByRole('button', { name: /Post now/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/similar enquiry already exists/i)).toBeInTheDocument();
    const confirmBtn = within(dialog).getByRole('button', { name: 'Post anyway' });
    expect(confirmBtn).toBeDisabled(); // reason needed
    await userEvent.type(within(dialog).getByLabelText('Why post it again?'), 'Different load');
    await userEvent.click(confirmBtn);
    await waitFor(() =>
      expect(post.mock.calls.filter((c) => !(c[2] as { params?: unknown }).params).length).toBe(2),
    );
    const finalCall = post.mock.calls.filter((c) => !(c[2] as { params?: unknown }).params)[1] as [
      string,
      Record<string, unknown>,
    ];
    expect(finalCall[1]).toMatchObject({
      removeRecipientKeys: ['VENDOR:v1'],
      confirm: ['DUPLICATE'],
      duplicateReason: 'Different load',
      version: 3,
    });
  });

  it('lists blocking errors (RFQ without attachment) in the user language', async () => {
    mockEnquiry(enquiry({ status: 'DRAFT', type: 'RFQ', actions: ['post'] }));
    post.mockRejectedValue(
      new AppError({
        status: 422,
        code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'attachmentFileIds', code: 'ATTACHMENT_REQUIRED', message: 'x' }],
      }),
    );
    renderRoute(<EnquiryPostPage />, '/enquiries/:id/post', '/enquiries/e1/post');
    expect(await screen.findByText('This enquiry cannot be posted yet')).toBeInTheDocument();
    expect(screen.getByText('Attach the customer email or RFQ file.')).toBeInTheDocument();
  });
});
