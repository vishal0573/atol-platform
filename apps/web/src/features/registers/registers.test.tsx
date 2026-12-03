import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { AxiosError } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: vi.fn() },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));
vi.mock('@/features/supply/ui', () => ({
  BranchSelect: () => <div data-testid="branch-select" />,
}));

import RegistersPage from './RegistersPage';

const row = (n: number, extra: object = {}) => ({
  id: `e${n}`,
  number: `ENQ-${n}`,
  status: 'QUOTING',
  type: 'SINGLE',
  client: { name: `Client ${n}` },
  branch: { name: 'Pune' },
  clientRatePaise: 1_250_000,
  createdAt: '2026-12-02T10:00:00Z',
  ...extra,
});
const base = [
  { key: 'number', type: 'text' },
  { key: 'status', type: 'text' },
  { key: 'client', type: 'text' },
  { key: 'created_at', type: 'datetime' },
];
const page = (columns: { key: string; type: string }[]) => ({
  data: [row(1), row(2)],
  meta: { page: 1, pageSize: 25, total: 2, totalPages: 1 },
  columns,
});

function mount(url: string, perms = ['reports.registers', 'reports.export']) {
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: perms, fieldGroups: [] },
    status: 'authenticated',
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/reports/registers/:name" element={<RegistersPage />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

const blobError = (code: string, status: number) => {
  const e = new AxiosError('x', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    data: new Blob([
      JSON.stringify({ status, code, type: 't', title: 'x', detail: 'x', params: { max: 10000 } }),
    ]),
  } as never);
  return e;
};

beforeEach(() => {
  vi.clearAllMocks();
  get.mockReset();
  get.mockImplementation((url: string) =>
    Promise.resolve({ data: url.endsWith('/export') ? new Blob(['x']) : page(base) }),
  );
});

describe('registers', () => {
  it('sends the filters from the URL (a drill-down link) to the API and shows them as removable chips', async () => {
    mount(
      '/reports/registers/enquiries?from=2026-12-01&to=2026-12-04&stage=converted&status=QUOTING',
    );
    expect(await screen.findByText('ENQ-1')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/registers/enquiries', {
      params: {
        from: '2026-12-01',
        to: '2026-12-04',
        stage: 'converted',
        status: 'QUOTING',
        page: 1,
        pageSize: 25,
      },
    });
    expect(screen.getByTestId('filter-chips')).toHaveTextContent('Stage: Converted');
  });

  it('draws exactly the columns the API lists: a confidential column that is absent is never rendered', async () => {
    mount('/reports/registers/enquiries');
    await screen.findByText('ENQ-1');
    expect(screen.queryByText('Client rate')).toBeNull();
    expect(screen.queryByText(/12,500/)).toBeNull();
  });

  it('draws the money column when the API lists it (Indian format)', async () => {
    get.mockImplementation(() =>
      Promise.resolve({ data: page([...base, { key: 'client_rate', type: 'money' }]) }),
    );
    mount('/reports/registers/enquiries');
    expect((await screen.findAllByText('₹12,500')).length).toBe(2);
    expect(screen.getAllByText(/Client rate/).length).toBeGreaterThan(0);
  });

  it('shows an empty state with a clear-filters action when filters match nothing', async () => {
    get.mockImplementation(() =>
      Promise.resolve({
        data: { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 }, columns: base },
      }),
    );
    mount('/reports/registers/enquiries?q=zzz');
    expect(await screen.findByRole('button', { name: /clear/i })).toBeInTheDocument();
  });

  it('hides Export without reports.export', async () => {
    mount('/reports/registers/enquiries', ['reports.registers']);
    await screen.findByText('ENQ-1');
    expect(screen.queryByTestId('export-btn')).toBeNull();
  });

  it('export too large: shows the server reason with Retry, no file', async () => {
    const create = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    get.mockImplementation((url: string) =>
      url.endsWith('/export')
        ? Promise.reject(blobError('EXPORT_TOO_LARGE', 422))
        : Promise.resolve({ data: page(base) }),
    );
    mount('/reports/registers/enquiries?stage=received');
    await screen.findByText('ENQ-1');
    fireEvent.click(screen.getByTestId('export-btn'));
    fireEvent.click(await screen.findByText('Excel (.xlsx)'));
    const err = await screen.findByTestId('export-error');
    expect(err).toHaveAttribute('data-code', 'EXPORT_TOO_LARGE');
    expect(err).toHaveTextContent('Too many rows to export at once');
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('export limit reached shows its own message; export sends the same filters and the chosen format', async () => {
    get.mockImplementation((url: string) =>
      url.endsWith('/export')
        ? Promise.reject(blobError('EXPORT_LIMIT_REACHED', 429))
        : Promise.resolve({ data: page(base) }),
    );
    mount('/reports/registers/enquiries?branchId=b1');
    await screen.findByText('ENQ-1');
    fireEvent.click(screen.getByTestId('export-btn'));
    fireEvent.click(await screen.findByText('CSV (.csv)'));
    expect(await screen.findByText(/Too many exports are running/)).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(
      '/registers/enquiries/export',
      expect.objectContaining({ params: { branchId: 'b1', format: 'csv' }, responseType: 'blob' }),
    );
  });

  it('successful export downloads the file and reports the row count', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    get.mockImplementation((url: string) =>
      url.endsWith('/export')
        ? Promise.resolve({
            data: new Blob(['x']),
            headers: {
              'content-disposition': 'attachment; filename="enquiries.xlsx"',
              'x-export-rows': '2',
            },
          })
        : Promise.resolve({ data: page(base) }),
    );
    mount('/reports/registers/enquiries');
    await screen.findByText('ENQ-1');
    fireEvent.click(screen.getByTestId('export-btn'));
    fireEvent.click(await screen.findByText('Excel (.xlsx)'));
    await waitFor(() =>
      expect(screen.getByTestId('export-done')).toHaveTextContent('enquiries.xlsx (2 rows)'),
    );
  });
});
