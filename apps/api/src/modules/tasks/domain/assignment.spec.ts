import { chooseAssignment } from './assignment';

const c = (id: string, load: number, backupId: string | null = null) => ({
  id,
  load,
  order: id,
  backupId,
});

describe('branch assignment rule', () => {
  it("picks the least loaded executive and that executive's own backup", () => {
    const r = chooseAssignment(
      [c('a', 3, 'b'), c('b', 1, 'a'), c('d', 2)],
      new Set(['a', 'b']),
      'bm',
    );
    expect(r).toEqual({ assigneeId: 'b', backupId: 'a', warnings: [] });
  });

  it('falls back to the next least loaded colleague as backup', () => {
    const r = chooseAssignment([c('a', 0), c('b', 5), c('d', 2)], new Set(), 'bm');
    expect(r).toMatchObject({ assigneeId: 'a', backupId: 'd' });
  });

  it('a lone executive has no backup', () => {
    expect(chooseAssignment([c('a', 0)], new Set(), 'bm')).toMatchObject({
      assigneeId: 'a',
      backupId: null,
    });
  });

  it('goes to the Branch Manager with a configuration warning when nobody is available', () => {
    expect(chooseAssignment([], new Set(), 'bm')).toEqual({
      assigneeId: 'bm',
      backupId: null,
      warnings: ['NO_ASSIGNEE_CONFIGURED'],
    });
    expect(chooseAssignment([], new Set(), null).assigneeId).toBeNull();
  });
});
