import { describe, expect, it } from 'vitest';
import { emailObjectSchema } from './emailPanels';

describe('email settings ranges (mirror the API registry)', () => {
  const attach = emailObjectSchema([
    { name: 'maxStoreMb', kind: 'int', min: 1, max: 100 },
    { name: 'maxSendMb', kind: 'int', min: 1, max: 25 },
  ]);
  it('accepts the defaults and rejects a send limit above 25 MB', () => {
    expect(attach.safeParse({ maxStoreMb: 15, maxSendMb: 25 }).success).toBe(true);
    expect(attach.safeParse({ maxStoreMb: 15, maxSendMb: 26 }).success).toBe(false);
    expect(attach.safeParse({ maxStoreMb: 0, maxSendMb: 5 }).success).toBe(false);
  });
  it('checks HH:mm times', () => {
    const s = emailObjectSchema([{ name: 'time', kind: 'time' }]);
    expect(s.safeParse({ time: '08:30' }).success).toBe(true);
    expect(s.safeParse({ time: '8:30am' }).success).toBe(false);
  });
});
