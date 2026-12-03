import { TASK_MACHINE } from './task.machine';

describe('task machine', () => {
  it('allows the documented transitions', () => {
    expect(TASK_MACHINE.next('OPEN', 'acknowledge')).toBe('ACKNOWLEDGED');
    expect(TASK_MACHINE.next('OPEN', 'pause')).toBe('PAUSED');
    expect(TASK_MACHINE.next('ACKNOWLEDGED', 'pause')).toBe('PAUSED');
    expect(TASK_MACHINE.next('PAUSED', 'resume', 'OPEN')).toBe('OPEN');
    expect(TASK_MACHINE.next('PAUSED', 'resume', 'ACKNOWLEDGED')).toBe('ACKNOWLEDGED');
    expect(TASK_MACHINE.next('OPEN', 'complete')).toBe('COMPLETED');
    expect(TASK_MACHINE.next('PAUSED', 'cancel')).toBe('CANCELLED');
  });

  it('refuses everything else with INVALID_STATE_TRANSITION', () => {
    for (const [from, action] of [
      ['ACKNOWLEDGED', 'acknowledge'],
      ['PAUSED', 'acknowledge'],
      ['PAUSED', 'complete'],
      ['COMPLETED', 'pause'],
      ['CANCELLED', 'resume'],
      ['OPEN', 'resume'],
    ] as const) {
      expect(() => TASK_MACHINE.next(from, action)).toThrow(
        expect.objectContaining({ code: 'INVALID_STATE_TRANSITION' }),
      );
    }
  });
});
