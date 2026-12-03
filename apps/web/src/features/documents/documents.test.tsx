import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/api/axios', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  API_BASE_URL: '/api/v1',
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import { checkFile } from '@/lib/upload';
import { absoluteLink, DOC_EXT } from './api';
import DocumentsPage from './DocumentsPage';
import { UploadDrawer } from './UploadDrawer';

const doc = {
  id: 'd1',
  title: 'Maa Durga RC',
  docType: 'RC',
  vendorId: 'v1',
  clientId: null,
  branchId: 'b1',
  expiresOn: '2026-12-20',
  archivedAt: null,
  createdAt: '2026-11-01T10:00:00Z',
  file: { fileName: 'rc.pdf', mime: 'application/pdf', sizeBytes: 2048 },
};

function renderIn(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '/*', element: <AntdApp>{ui}</AntdApp> }]);
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions: ['docs.manage'] },
    status: 'authenticated',
  });
  get.mockImplementation((url: string) => {
    if (url === '/documents')
      return Promise.resolve({
        data: { data: [doc], meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 } },
      });
    if (url === '/documents/d1/link')
      return Promise.resolve({
        data: {
          url: '/api/v1/files/signed/TOKEN123',
          expiresAt: '2026-12-04T10:05:00Z',
          expiresInSec: 300,
        },
      });
    return Promise.resolve({ data: { data: [], meta: {} } });
  });
});

describe('upload validation', () => {
  it('mirrors the API types and size limit', () => {
    const rule = { exts: DOC_EXT, maxMb: 10 };
    expect(checkFile({ name: 'a.pdf', size: 1000 }, rule)).toBeNull();
    expect(checkFile({ name: 'a.XLSX', size: 1000 }, rule)).toBeNull();
    expect(checkFile({ name: 'a.exe', size: 1000 }, rule)).toBe('type');
    expect(checkFile({ name: 'a.pdf', size: 11 * 1_048_576 }, rule)).toBe('size');
    expect(checkFile({ name: 'a.pdf', size: 0 }, rule)).toBe('empty');
  });

  it('rejects a disallowed file in the form and never posts', async () => {
    const { container } = renderIn(<UploadDrawer open onClose={() => undefined} />);
    await screen.findByText('Upload a document');
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(['x'], 'virus.exe'), { applyAccept: false });
    expect(await screen.findByText(/This file type is not allowed/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Title'), 'Bad file');
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await waitFor(() =>
      expect(screen.getAllByText(/Choose a file|not allowed/).length).toBeGreaterThan(0),
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('shows the size error for a file over the limit', async () => {
    renderIn(<UploadDrawer open onClose={() => undefined} />);
    await screen.findByText('Upload a document');
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const big = new File(['x'], 'big.pdf');
    Object.defineProperty(big, 'size', { value: 11 * 1_048_576 });
    await userEvent.upload(input, big);
    expect(await screen.findByText('The file is larger than 10 MB.')).toBeInTheDocument();
  });
});

describe('signed links', () => {
  it('makes the API link absolute', () => {
    expect(absoluteLink('/api/v1/files/signed/T')).toMatch(
      /^https?:\/\/[^/]+\/api\/v1\/files\/signed\/T$/,
    );
  });

  it('opens a document through a freshly requested signed link, never listing the URL', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderIn(<DocumentsPage />);
    expect(await screen.findByText('Maa Durga RC')).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('TOKEN123');
    await userEvent.click(screen.getByRole('button', { name: /Open: Maa Durga RC/ }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(get).toHaveBeenCalledWith('/documents/d1/link');
    click.mockRestore();
  });

  it('shows the link with its expiry when sharing', async () => {
    renderIn(<DocumentsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Share link: Maa Durga RC/ }));
    expect((await screen.findAllByDisplayValue(/files\/signed\/TOKEN123/)).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(/works for about 5 minutes/)).toBeInTheDocument();
  });
});

describe('states', () => {
  it('shows the empty state with an upload action', async () => {
    get.mockResolvedValue({
      data: { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 } },
    });
    renderIn(<DocumentsPage />);
    expect(await screen.findByText(/No documents yet/)).toBeInTheDocument();
  });
});
