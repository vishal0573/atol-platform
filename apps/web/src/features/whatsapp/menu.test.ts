import { describe, expect, it } from 'vitest';
import { hasPermission, type Me } from '@/stores/authStore';
import { COMMUNICATION_MENU_CHILDREN } from './menu';

const me = (permissions: string[]): Me => ({ id: 'u', name: 'U', permissions });
const log = COMMUNICATION_MENU_CHILDREN.find((m) => m.key === 'wa-log')!;

describe('delivery log menu entry (doc 03: comms.cost)', () => {
  it('shows for comms.cost and not for wa.report alone', () => {
    expect(hasPermission(me(['comms.cost']), log.perm)).toBe(true);
    expect(hasPermission(me(['wa.report']), log.perm)).toBe(false);
  });
});
