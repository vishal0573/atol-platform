import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/api/axios', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import { useOptionLabel, useOptions } from './useOptions';

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={qc}>{children}</QueryClientProvider>
);

beforeEach(() => {
  get.mockReset();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('useOptions', () => {
  it('shows the built-in labels while loading and when the API fails', async () => {
    get.mockImplementation(() => Promise.reject(new Error('down')));
    const { result } = renderHook(() => useOptions('PRIORITY'), { wrapper });
    expect(result.current.map((o) => o.label)).toEqual(['Normal', 'Urgent', 'Critical']);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(result.current).toHaveLength(3);
  });

  it('uses the admin list when loaded: order, relabel, hidden values gone', async () => {
    get.mockResolvedValue({
      data: {
        data: [
          { id: '1', code: 'URGENT', name: 'Rush', nameHi: null },
          { id: '2', code: 'NORMAL', name: 'Normal', nameHi: null },
        ],
      },
    });
    const { result } = renderHook(() => useOptions('PRIORITY'), { wrapper });
    await waitFor(() => expect(result.current[0]).toEqual({ value: 'URGENT', label: 'Rush' }));
    expect(result.current).toHaveLength(2);
  });

  it('can key by name (states) and keeps a value the record already holds', async () => {
    get.mockResolvedValue({
      data: { data: [{ id: '1', code: 'GOA', name: 'Goa', nameHi: 'गोवा' }] },
    });
    const { result } = renderHook(() => useOptions('STATE', { value: 'name', keep: 'Atlantis' }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.some((o) => o.value === 'Goa')).toBe(true));
    expect(result.current.map((o) => o.value)).toContain('Atlantis');
  });

  it('useOptionLabel falls back to the built-in label for a hidden code, then to the raw code', async () => {
    get.mockResolvedValue({ data: { data: [{ id: '1', code: 'RC', name: 'RC', nameHi: null }] } });
    const { result } = renderHook(() => useOptionLabel('DOC_TYPE'), { wrapper });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(result.current('INSURANCE')).toBe('Insurance');
    expect(result.current('CUSTOM_X')).toBe('CUSTOM_X');
    expect(result.current(null)).toBe('');
  });
});
