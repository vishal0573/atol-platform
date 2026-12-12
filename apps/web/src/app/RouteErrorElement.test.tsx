import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { RouteErrorElement } from './RouteErrorElement';

const report = vi.hoisted(() => vi.fn());
vi.mock('@/lib/sentry', () => ({ reportRouteError: report }));

function Boom(): never {
  throw new Error('boom');
}

describe('RouteErrorElement', () => {
  it('reports a thrown route error once', () => {
    report.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const router = createMemoryRouter([
      { path: '/', element: <Boom />, errorElement: <RouteErrorElement /> },
    ]);
    render(<RouterProvider router={router} />);
    expect(report).toHaveBeenCalledTimes(1);
    expect((report.mock.calls[0]![0] as Error).message).toBe('boom');
  });
});
