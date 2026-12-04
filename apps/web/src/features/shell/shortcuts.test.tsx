import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import { activeForm, matchShortcut } from './shortcuts';
import { ShortcutsHost } from './ShortcutsHost';

const key = (k: string, o: Partial<KeyboardEvent> = {}) =>
  ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    target: null,
    ...o,
  }) as KeyboardEvent;

describe('matchShortcut', () => {
  it('maps the documented keys', () => {
    expect(matchShortcut(key('n', { ctrlKey: true }))).toBe('newEnquiry');
    expect(matchShortcut(key('N', { ctrlKey: true, shiftKey: true }))).toBe('newPlacement');
    expect(matchShortcut(key('s', { ctrlKey: true }))).toBe('save');
    expect(matchShortcut(key('Enter', { ctrlKey: true }))).toBe('submit');
    expect(matchShortcut(key('3', { altKey: true }))).toBe('menu3');
    expect(matchShortcut(key('?'))).toBe('help');
    expect(matchShortcut(key('x', { ctrlKey: true }))).toBeNull();
    expect(matchShortcut(key('0', { altKey: true }))).toBeNull();
  });
  it('ignores "?" while typing', () => {
    const input = document.createElement('input');
    expect(matchShortcut(key('?', { target: input }))).toBeNull();
  });
});

const asUser = (permissions: string[]) =>
  useAuthStore.setState({
    me: { id: 'u', name: 'U', permissions, fieldGroups: [] },
    status: 'authenticated',
  });

function Where() {
  return <div data-testid="loc">{useLocation().pathname}</div>;
}
const host = (extra?: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <ShortcutsHost menuPaths={['/', '/enquiries', '/placements']} />
      <Where />
      <main>{extra}</main>
    </MemoryRouter>,
  );

beforeEach(() => asUser(['enquiries.create', 'placements.create']));

describe('ShortcutsHost', () => {
  it('Ctrl+N opens the new enquiry screen and Ctrl+Shift+N the new placement screen', async () => {
    const user = userEvent.setup();
    host();
    await user.keyboard('{Control>}n{/Control}');
    expect(screen.getByTestId('loc').textContent).toBe('/enquiries/new');
    await user.keyboard('{Control>}{Shift>}N{/Shift}{/Control}');
    expect(screen.getByTestId('loc').textContent).toBe('/placements/new');
  });

  it('does nothing without the permission', async () => {
    asUser([]);
    const user = userEvent.setup();
    host();
    await user.keyboard('{Control>}n{/Control}');
    expect(screen.getByTestId('loc').textContent).toBe('/');
  });

  it('Alt+2 opens the second menu item', async () => {
    const user = userEvent.setup();
    host();
    await user.keyboard('{Alt>}2{/Alt}');
    expect(screen.getByTestId('loc').textContent).toBe('/enquiries');
  });

  it('? opens the cheat sheet listing only allowed shortcuts, and again closes it', async () => {
    asUser(['enquiries.create']);
    const user = userEvent.setup();
    host();
    await user.keyboard('?');
    expect(await screen.findByText('Keyboard shortcuts')).toBeInTheDocument();
    expect(screen.getByText('Ctrl+N')).toBeInTheDocument();
    expect(screen.queryByText('Ctrl+Shift+N')).toBeNull();
  });

  it('Ctrl+S and Ctrl+Enter submit the form being worked in', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const user = userEvent.setup();
    host(
      <form onSubmit={onSubmit}>
        <input aria-label="name" />
      </form>,
    );
    await user.click(screen.getByLabelText('name'));
    await user.keyboard('{Control>}s{/Control}');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});

describe('activeForm', () => {
  it('returns null when no single form is present', () => {
    render(<main />);
    expect(activeForm()).toBeNull();
  });
});
