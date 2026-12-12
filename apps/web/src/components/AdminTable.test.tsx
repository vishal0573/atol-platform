import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminTable, type AdminColumn, type Paged } from './AdminTable';

const bp = vi.hoisted(() => ({ value: 'xs' as string }));
vi.mock('@/hooks/useBp', () => ({ useBp: () => bp.value }));

interface Row {
  id: string;
  number: string;
  status: string;
  client: string;
  note: string;
}
const rows: Row[] = [
  { id: '1', number: 'ENQ-1', status: 'Open', client: 'Acme', note: 'Low-priority note' },
  { id: '2', number: 'ENQ-2', status: 'Closed', client: 'Beta', note: 'Other' },
];
const columns: AdminColumn<Row>[] = [
  { key: 'number', title: 'Number', card: 'title', render: (r) => r.number },
  { key: 'status', title: 'Status', card: 'badge', render: (r) => <span>{r.status}</span> },
  { key: 'client', title: 'Client', render: (r) => r.client },
  { key: 'note', title: 'Note', priority: 3, render: (r) => r.note },
  {
    key: 'act',
    title: '',
    card: 'actions',
    render: (r) => <button type="button">{`Act ${r.id}`}</button>,
  },
];
const ok = (data: Row[]) => ({
  data: { data } as Paged<Row>,
  isPending: false,
  isError: false,
  error: null,
  refetch: () => undefined,
});

beforeEach(() => {
  bp.value = 'xs';
});

describe('AdminTable', () => {
  it('renders a card list on phones with title, badge, fields and actions', () => {
    render(<AdminTable query={ok(rows)} columns={columns} rowKey={(r) => r.id} />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('ENQ-1')).toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Act 2' })).toBeInTheDocument();
  });

  it('opens the row on card tap but not on an action tap', () => {
    const onRowClick = vi.fn();
    render(
      <AdminTable
        query={ok(rows)}
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={onRowClick}
      />,
    );
    fireEvent.click(screen.getByText('ENQ-2'));
    expect(onRowClick).toHaveBeenCalledWith(rows[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Act 1' }));
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  it('hides low-priority columns at md and shows them at lg', () => {
    bp.value = 'md';
    const { unmount } = render(
      <AdminTable query={ok(rows)} columns={columns} rowKey={(r) => r.id} />,
    );
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('Low-priority note')).toBeNull();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    unmount();
    bp.value = 'lg';
    render(<AdminTable query={ok(rows)} columns={columns} rowKey={(r) => r.id} />);
    expect(screen.getByText('Low-priority note')).toBeInTheDocument();
  });

  it('shows the empty and error states in card mode', () => {
    const { unmount } = render(
      <AdminTable
        query={ok([])}
        columns={columns}
        rowKey={(r) => r.id}
        empty={{ title: 'Nothing here' }}
      />,
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    unmount();
    render(
      <AdminTable
        query={{
          data: undefined,
          isPending: false,
          isError: true,
          error: new Error('x'),
          refetch: () => undefined,
        }}
        columns={columns}
        rowKey={(r) => r.id}
      />,
    );
    expect(screen.queryByText('ENQ-1')).toBeNull();
  });

  it('paginates cards', () => {
    const onPageChange = vi.fn();
    render(
      <AdminTable
        query={{
          ...ok(rows),
          data: { data: rows, meta: { page: 1, pageSize: 2, total: 6, totalPages: 3 } },
        }}
        columns={columns}
        rowKey={(r) => r.id}
        pageSize={2}
        onPageChange={onPageChange}
      />,
    );
    fireEvent.click(screen.getByTitle('Next Page'));
    expect(onPageChange).toHaveBeenCalledWith(2, 2);
  });
});
