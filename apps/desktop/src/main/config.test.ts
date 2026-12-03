import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getVersion: () => '1.0.0', isPackaged: false } }));

import { resolveChannel } from './config';

describe('resolveChannel', () => {
  it('uses the pre-release tag', () => {
    expect(resolveChannel('1.0.1-staging.3')).toBe('staging');
    expect(resolveChannel('1.0.1')).toBe('stable');
  });
});
