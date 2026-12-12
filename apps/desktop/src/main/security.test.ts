import { describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  buildCsp,
  isAllowedExternalUrl,
  isAppNavigation,
  isSafeDeepLink,
  isTrustedSender,
  safeRelativePath,
} from './security';

describe('isAllowedExternalUrl', () => {
  it.each(['https://wa.me/911234567890', 'http://example.com/x?y=1'])('allows %s', (u) =>
    expect(isAllowedExternalUrl(u)).toBe(true),
  );
  it.each([
    'file:///c:/windows/system32/calc.exe',
    'javascript:alert(1)',
    'ms-msdt:/id',
    'smb://host/share',
    'tel:+911234567890',
    'https://user:pw@example.com',
    'not a url',
    '',
  ])('rejects %s', (u) => expect(isAllowedExternalUrl(u)).toBe(false));
});

describe('isAppNavigation', () => {
  it('allows same origin only', () => {
    expect(isAppNavigation(`${APP_ORIGIN}/tasks/1`, APP_ORIGIN)).toBe(true);
    expect(isAppNavigation('https://evil.example/', APP_ORIGIN)).toBe(false);
    expect(isAppNavigation('atol://app.evil.example/', APP_ORIGIN)).toBe(false);
    expect(isAppNavigation('http://localhost:5173/x', 'http://localhost:5173')).toBe(true);
    expect(isAppNavigation('http://localhost:5174/x', 'http://localhost:5173')).toBe(false);
    expect(isAppNavigation('garbage', APP_ORIGIN)).toBe(false);
  });
});

describe('isSafeDeepLink', () => {
  it('accepts in-app paths', () => {
    expect(isSafeDeepLink('/tasks/123')).toBe(true);
    expect(isSafeDeepLink('/placements/9?tab=quotes')).toBe(true);
  });
  it.each(['//evil.example', 'https://evil.example', 'tasks/1', '/a\\b', '/a\nb', '', 5, null])(
    'rejects %s',
    (v) => expect(isSafeDeepLink(v)).toBe(false),
  );
});

describe('isTrustedSender', () => {
  const ok = { url: `${APP_ORIGIN}/`, isMainFrame: true, isMainWindow: true };
  it('accepts the main frame of the main window on the app origin', () => {
    expect(isTrustedSender(ok, APP_ORIGIN)).toBe(true);
  });
  it('rejects subframes, other windows, foreign origins and missing urls', () => {
    expect(isTrustedSender({ ...ok, isMainFrame: false }, APP_ORIGIN)).toBe(false);
    expect(isTrustedSender({ ...ok, isMainWindow: false }, APP_ORIGIN)).toBe(false);
    expect(isTrustedSender({ ...ok, url: 'https://evil.example/' }, APP_ORIGIN)).toBe(false);
    expect(isTrustedSender({ ...ok, url: undefined }, APP_ORIGIN)).toBe(false);
  });
});

describe('buildCsp', () => {
  it('is strict for scripts and lists connect origins', () => {
    const csp = buildCsp({ connectOrigins: ['https://api.example.invalid'] });
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("connect-src 'self' https://api.example.invalid");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });
  it('allows Sentry ingest origins', () => {
    const csp = buildCsp({ connectOrigins: [] });
    expect(csp).toContain('https://*.ingest.sentry.io https://*.ingest.de.sentry.io');
  });
  it('only dev relaxes scripts', () => {
    expect(buildCsp({ connectOrigins: [], dev: true })).toContain('unsafe-eval');
  });
});

describe('safeRelativePath', () => {
  it('normalises and rejects traversal', () => {
    expect(safeRelativePath('/assets/a.js')).toBe('assets/a.js');
    expect(safeRelativePath('/')).toBe('');
    expect(safeRelativePath('/../secret')).toBeNull();
    expect(safeRelativePath('/a/%2e%2e/b')).toBeNull();
    expect(safeRelativePath('/a\\..\\b')).toBeNull();
    expect(safeRelativePath('/%00')).toBeNull();
    expect(safeRelativePath('/%E0%A4%A')).toBeNull();
  });
});
