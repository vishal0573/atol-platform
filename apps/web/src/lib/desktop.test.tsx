import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { isInAppPath, useDesktopBridge } from './desktop';

const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

function fakeBridge() {
  let click: ((link: string) => void) | undefined;
  const bridge = {
    platform: 'win32',
    appVersion: '1.0.0',
    channel: 'stable' as const,
    socketUrl: null,
    notify: vi.fn().mockResolvedValue(true),
    setBadge: vi.fn().mockResolvedValue(true),
    setLanguage: vi.fn().mockResolvedValue(true),
    onNotificationClick: vi.fn((cb: (l: string) => void) => {
      click = cb;
      return () => undefined;
    }),
    update: {
      getStatus: vi.fn(),
      check: vi.fn(),
      install: vi.fn(),
      onStatus: vi.fn(),
    },
  };
  return { bridge, click: (l: string) => click?.(l) };
}

afterEach(() => {
  delete window.atolDesktop;
});

describe('desktop bridge', () => {
  it('is a no-op in the browser', () => {
    expect(() => renderHook(() => useDesktopBridge(3), { wrapper })).not.toThrow();
  });

  it('pushes the unread count and language, and navigates on native click', () => {
    const { bridge, click } = fakeBridge();
    window.atolDesktop = bridge;
    const { result } = renderHook(
      () => {
        useDesktopBridge(4);
        return useLocation();
      },
      { wrapper },
    );
    expect(bridge.setBadge).toHaveBeenCalledWith(4);
    expect(bridge.setLanguage).toHaveBeenCalledWith(i18n.language === 'hi' ? 'hi' : 'en');
    expect(result.current.pathname).toBe('/');

    act(() => click('/tasks/42'));
    expect(result.current.pathname).toBe('/tasks/42');
    act(() => click('//evil.example'));
    expect(result.current.pathname).toBe('/tasks/42');
  });

  it('only accepts in-app paths', () => {
    expect(isInAppPath('/tasks/1')).toBe(true);
    expect(isInAppPath('//evil.example')).toBe(false);
    expect(isInAppPath('https://evil.example')).toBe(false);
    expect(isInAppPath(undefined)).toBe(false);
  });
});
