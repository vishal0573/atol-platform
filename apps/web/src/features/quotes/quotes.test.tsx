import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { renderScreen } from '@/test/render';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

// The live hook: keep the handlers so a test can fire a socket event.
let liveHandlers: Record<string, (p: unknown) => void> = {};
vi.mock('@/features/enquiries/live', () => ({
  useLiveRoom: () => undefined,
  useLiveEvents: (h: Record<string, (p: unknown) => void>) => {
    liveHandlers = h;
    return { connected: true };
  },
}));

import { AssistedQuoteDrawer } from './AssistedQuoteDrawer';
import { QuoteGridTab } from './QuoteGrid';
import { SelectQuoteDialog } from './SelectQuoteDialog';
import type { QuoteGrid, QuoteRow } from './api';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });

const row = (over: Partial<QuoteRow> = {}): QuoteRow => ({
  id: 'q1',
  enquiryLineId: null,
  lineNo: null,
  vendor: { id: 'v1', firm: 'Jai Bhawani Roadlines', type: 'BROKER' },
  approved: true,
  contactStatus: 'QUOTED',
  status: 'SUBMITTED',
  source: 'APP',
  isAssisted: false,
  enteredBy: null,
  onBehalfOf: null,
  qtyAvailable: 2,
  availability: 'NOW',
  availableAt: null,
  validTill: null,
  remarks: null,
  isLate: false,
  revisionNo: 1,
  revised: false,
  anomalyFlag: false,
  locked: false,
  receivedAt: '2026-12-03T10:00:00Z',
  ...over,
});

const rated = (over: Partial<QuoteRow> = {}) =>
  row({
    ratePaise: 1_680_000,
    rate2Paise: null,
    totalPaise: 1_680_000,
    variance: { last: -1.2, m1: null, m3: -2.6, m6: null, m12: null, band: 'GREEN', basis: 'last' },
    ...over,
  });

const grid = (over: Partial<QuoteGrid> = {}): QuoteGrid => ({
  requirement: {
    kind: 'placement',
    id: 'p1',
    number: 'PLC-1',
    status: 'QUOTES_RECEIVED',
    quoteDeadlineAt: null,
    qtyRequired: 3,
  },
  canSeeRates: true,
  lines: [
    {
      lineId: null,
      lineNo: null,
      qty: 3,
      route: 'Mumbai - Pune',
      vehicleType: '14ft',
      targetRatePaise: null,
      quoteCount: 1,
      singleQuote: true,
      summary: { lowestPaise: 1_680_000, averagePaise: 1_680_000, medianPaise: 1_680_000 },
      benchmark: null,
    },
  ],
  rows: [rated()],
  noQuote: [
    {
      vendor: { id: 'v2', firm: 'Maa Durga Logistics', type: 'BROKER' },
      approved: false,
      contactStatus: 'SEEN',
      deliveryStatus: 'DELIVERED',
    },
  ],
  ...over,
});

const tableView = async () => userEvent.click(await screen.findByText('Table'));

const mockGrid = (g: QuoteGrid) =>
  get.mockImplementation((url: string) => {
    if (url === '/lookups/reason-codes')
      return Promise.resolve({
        data: {
          data: [{ id: 'rc1', code: 'LATE', name: 'Client agreed to wait', nameHi: null }],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        },
      });
    return Promise.resolve({ data: g });
  });

beforeEach(() => {
  vi.clearAllMocks();
  liveHandlers = {};
  asUser(['quotes.view_all', 'quotes.assist', 'quotes.select']);
});

describe('quote grid', () => {
  it('shows rates, variance and summary when the API sends them', async () => {
    mockGrid(grid());
    renderScreen(<QuoteGridTab kind="placement" id="p1" />);
    expect(await screen.findByText('Jai Bhawani Roadlines')).toBeInTheDocument();
    expect(screen.getAllByText('₹16,800').length).toBeGreaterThan(0);
    expect(screen.getByTestId('variance-tag')).toHaveAttribute('data-band', 'GREEN');
    expect(screen.getByTestId('variance-tag')).toHaveTextContent('-1.2%');
    expect(screen.queryByTestId('rates-hidden')).not.toBeInTheDocument();
    expect(screen.queryByText('Margin')).not.toBeInTheDocument(); // no marginPaise in the rows
  });

  it('renders only what is present when rates are masked', async () => {
    mockGrid(
      grid({
        canSeeRates: false,
        rows: [row()],
        lines: [{ ...grid().lines[0]!, summary: undefined, benchmark: undefined }],
      }),
    );
    renderScreen(<QuoteGridTab kind="placement" id="p1" />);
    expect(await screen.findByText('Jai Bhawani Roadlines')).toBeInTheDocument();
    expect(screen.getByTestId('rates-hidden')).toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('variance-tag')).not.toBeInTheDocument();
    expect(screen.queryByText('Vs benchmark')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tile-lowest')).not.toBeInTheDocument();
  });

  it('shows the margin column only when the server sent margin', async () => {
    mockGrid(grid({ rows: [rated({ marginPaise: 120_000 })] }));
    renderScreen(<QuoteGridTab kind="placement" id="p1" />);
    await tableView();
    expect((await screen.findAllByText('Margin')).length).toBeGreaterThan(0);
    expect(screen.getByText('₹1,200')).toBeInTheDocument();
  });

  it('refetches when a quote socket event arrives, and highlights the new row', async () => {
    mockGrid(grid());
    renderScreen(<QuoteGridTab kind="placement" id="p1" />);
    await tableView();
    await screen.findByText('Jai Bhawani Roadlines');
    const before = get.mock.calls.length;
    mockGrid(
      grid({
        rows: [
          rated(),
          rated({
            id: 'q2',
            vendor: { id: 'v3', firm: 'Demo Transport Co', type: 'BROKER' },
            ratePaise: 1_790_000,
            totalPaise: 1_790_000,
          }),
        ],
      }),
    );
    // an event for another requirement is ignored
    act(() => liveHandlers['quote.created']?.({ requirementId: 'other' }));
    expect(get.mock.calls.length).toBe(before);
    act(() =>
      liveHandlers['quote.created']?.({ requirementId: 'p1', quoteId: 'q2', status: 'SUBMITTED' }),
    );
    expect(await screen.findByText('Demo Transport Co')).toBeInTheDocument();
    expect(get.mock.calls.length).toBeGreaterThan(before);
    await waitFor(() =>
      expect(document.querySelector('tr[data-fresh="true"]')).toHaveTextContent(
        'Demo Transport Co',
      ),
    );
  });

  it('opens the assisted entry from a vendor not heard from', async () => {
    mockGrid(grid());
    renderScreen(<QuoteGridTab kind="placement" id="p1" />);
    await userEvent.click(within(await screen.findByTestId('no-quote')).getByRole('button'));
    expect(await screen.findByText('Enter a rate for a broker')).toBeInTheDocument();
  });
});

describe('assisted quote entry', () => {
  const open = (g = grid()) =>
    renderScreen(
      <AssistedQuoteDrawer
        open
        onClose={() => undefined}
        kind="placement"
        requirementId="p1"
        grid={g}
      />,
    );

  it('validates before sending', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: /Save rate$/ }));
    expect(await screen.findByText('Please choose one.')).toBeInTheDocument();
    expect(screen.getByText('This field is required.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('lists only recipients, and Enter in the rate field saves with an Idempotency-Key', async () => {
    post.mockResolvedValue({ data: {} });
    open();
    await userEvent.click((await screen.findAllByRole('combobox'))[0] as HTMLElement);
    expect(screen.getAllByText(/Maa Durga Logistics|Jai Bhawani Roadlines/).length).toBeGreaterThan(
      0,
    );
    await userEvent.click(await screen.findByText('Maa Durga Logistics'));
    const rate = screen.getByLabelText('Rate per vehicle');
    await userEvent.type(rate, '17250{Enter}');
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body, config] = post.mock.calls[0] as [
      string,
      Record<string, unknown>,
      { headers: Record<string, string> },
    ];
    expect(url).toBe('/quotes/assisted');
    expect(body).toMatchObject({
      placementId: 'p1',
      vendorId: 'v2',
      source: 'PHONE',
      ratePaise: 1_725_000,
      qtyAvailable: 3,
      availability: 'NOW',
    });
    expect(config.headers['Idempotency-Key']).toMatch(/[0-9a-f-]{36}/);
  });

  it('puts a server VENDOR_NOT_RECIPIENT error under the vendor field in the UI language', async () => {
    const { AppError } = await import('@/api/problem');
    post.mockRejectedValue(
      new AppError({
        status: 422,
        code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'vendorId', code: 'VENDOR_NOT_RECIPIENT', message: 'x' }],
      }),
    );
    open();
    await userEvent.click((await screen.findAllByRole('combobox'))[0] as HTMLElement);
    await userEvent.click(await screen.findByText('Maa Durga Logistics'));
    await userEvent.type(screen.getByLabelText('Rate per vehicle'), '17250{Enter}');
    expect(await screen.findByText(/This vendor was not sent the requirement/)).toBeInTheDocument();
  });
});

describe('select a quote', () => {
  const show = (r: QuoteRow) =>
    renderScreen(
      <SelectQuoteDialog open row={r} kind="placement" canSeeRates onClose={() => undefined} />,
    );

  it('selects an on-time quote with the quantity and no reason', async () => {
    post.mockResolvedValue({ data: {} });
    mockGrid(grid());
    show(rated());
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /Select broker$/ }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe('/quotes/q1/select');
    expect(body).toEqual({ qty: 1 });
  });

  it('above the last placed rate: warns with both figures and needs a reason of 5 characters', async () => {
    post.mockResolvedValue({ data: {} });
    mockGrid(grid());
    show(
      rated({
        lastPlaced: {
          ratePaise: 2_000_000,
          placedAt: '2026-12-12T10:00:00Z',
          deltaPaise: 50_000,
          variancePct: 2.5,
          needsReason: true,
        },
      }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('select-above-last')).toHaveTextContent(
      /Last placed at .*20,000 on 12-Dec-2026\. This quote is .*500 \(2\.5%\) higher\. Give a reason\./,
    );
    await userEvent.click(within(dialog).getByRole('button', { name: /Select broker$/ }));
    expect(post).not.toHaveBeenCalled();
    await userEvent.type(
      within(dialog).getByLabelText(/Reason for the higher rate/),
      'Festival season',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: /Select broker$/ }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect((post.mock.calls[0] as [string, Record<string, unknown>])[1]).toMatchObject({
      remarks: 'Festival season',
    });
  });

  it('a late quote cannot be selected without a LATE_QUOTE reason', async () => {
    post.mockResolvedValue({ data: {} });
    mockGrid(grid());
    show(rated({ isLate: true }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/came after the quote deadline/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /Select broker$/ }));
    expect(await within(dialog).findByText('Please choose one.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('combobox'));
    await userEvent.click(await screen.findByText('Client agreed to wait'));
    await userEvent.click(within(dialog).getByRole('button', { name: /Select broker$/ }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect((post.mock.calls[0] as [string, Record<string, unknown>])[1]).toMatchObject({
      qty: 1,
      reasonCodeId: 'rc1',
    });
  });
});
