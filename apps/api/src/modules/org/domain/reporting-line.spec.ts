import {
  ChainEmployee,
  findReportingLoop,
  reportingDepth,
  resolveEscalationChain,
  wouldCreateLoop,
} from './reporting-line';

const mgr = (map: Record<string, string | null>) => (id: string) => map[id] ?? null;

describe('wouldCreateLoop', () => {
  const managerOf = mgr({ staff: 'bm', bm: 'rm', rm: 'zh', zh: null });
  it('rejects the employee as their own manager', () => {
    expect(wouldCreateLoop('bm', 'bm', managerOf)).toBe(true);
  });
  it('rejects a manager who already reports (directly or indirectly) to the employee', () => {
    expect(wouldCreateLoop('rm', 'staff', managerOf)).toBe(true);
    expect(wouldCreateLoop('zh', 'bm', managerOf)).toBe(true);
  });
  it('allows a clean upward or sideways assignment', () => {
    expect(wouldCreateLoop('staff', 'zh', managerOf)).toBe(false);
    expect(wouldCreateLoop('bm', null, managerOf)).toBe(false);
  });
  it('does not extend an existing loop above the manager', () => {
    expect(wouldCreateLoop('x', 'a', mgr({ a: 'b', b: 'a' }))).toBe(true);
  });
});

describe('reportingDepth / findReportingLoop', () => {
  it('counts managers above', () => {
    expect(reportingDepth('staff', mgr({ staff: 'bm', bm: 'rm', rm: null }))).toBe(2);
  });
  it('detects a cycle in a whole graph', () => {
    const g = new Map<string, string | null>([
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'a'],
      ['d', 'a'],
    ]);
    expect(findReportingLoop(g)?.sort()).toEqual(['a', 'b', 'c']);
  });
  it('returns null for a tree', () => {
    const g = new Map<string, string | null>([
      ['a', null],
      ['b', 'a'],
      ['c', 'b'],
    ]);
    expect(findReportingLoop(g)).toBeNull();
  });
});

describe('resolveEscalationChain', () => {
  const e = (
    id: string,
    levelRank: number,
    managerId: string | null,
    extra: Partial<ChainEmployee> = {},
  ): ChainEmployee => ({
    id,
    name: id.toUpperCase(),
    managerId,
    levelRank,
    isActive: true,
    onLeave: false,
    ...extra,
  });
  const all = (...list: ChainEmployee[]) => new Map(list.map((x) => [x.id, x]));
  const allOn = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);

  it('walks the reporting line in order', () => {
    const employees = all(
      e('exec', 9, 'bm'),
      e('bm', 8, 'rm'),
      e('rm', 7, 'zh'),
      e('zh', 6, 'md'),
      e('md', 1, null),
    );
    const r = resolveEscalationChain({ startId: 'exec', employees, enabledRanks: allOn });
    expect(r.steps.map((s) => s.employeeId)).toEqual(['bm', 'rm', 'zh', 'md']);
    expect(r.skipped).toEqual([]);
  });

  it('skips a vacant (exited) post and records why', () => {
    const employees = all(
      e('bm', 8, 'rm'),
      e('rm', 7, 'zh', { isActive: false }),
      e('zh', 6, 'dir'),
      e('dir', 2, null),
    );
    const r = resolveEscalationChain({ startId: 'bm', employees, enabledRanks: allOn });
    expect(r.steps.map((s) => s.employeeId)).toEqual(['zh', 'dir']);
    expect(r.skipped).toEqual([{ employeeId: 'rm', name: 'RM', levelRank: 7, reason: 'VACANT' }]);
  });

  it('skips a switched-off level (Marketing VP off)', () => {
    const employees = all(
      e('exec', 9, 'vp'),
      e('vp', 4, 'cmo'),
      e('cmo', 3, 'dir'),
      e('dir', 2, null),
    );
    const r = resolveEscalationChain({
      startId: 'exec',
      employees,
      enabledRanks: new Set([1, 2, 3, 9]),
    });
    expect(r.steps.map((s) => s.employeeId)).toEqual(['cmo', 'dir']);
    expect(r.skipped[0]).toMatchObject({ employeeId: 'vp', reason: 'LEVEL_OFF' });
  });

  it('uses the active delegate for a manager on leave', () => {
    const employees = all(
      e('exec', 9, 'bm'),
      e('bm', 8, 'rm', { onLeave: true }),
      e('rm', 7, null),
      e('deputy', 8, null),
    );
    const r = resolveEscalationChain({
      startId: 'exec',
      employees,
      enabledRanks: allOn,
      activeDelegateOf: (id) => (id === 'bm' ? 'deputy' : null),
    });
    expect(r.steps[0]).toMatchObject({ employeeId: 'deputy', delegateOf: 'bm', levelRank: 8 });
    expect(r.steps[1]?.employeeId).toBe('rm');
  });

  it('keeps a manager on leave when there is no delegate (flagged)', () => {
    const employees = all(e('exec', 9, 'bm'), e('bm', 8, null, { onLeave: true }));
    const r = resolveEscalationChain({ startId: 'exec', employees, enabledRanks: allOn });
    expect(r.steps).toEqual([expect.objectContaining({ employeeId: 'bm', onLeave: true })]);
  });

  it('never ends empty: appends Director / MD when everything above is vacant or off', () => {
    const employees = all(e('exec', 9, 'bm'), e('bm', 8, null, { isActive: false }));
    const r = resolveEscalationChain({
      startId: 'exec',
      employees,
      enabledRanks: allOn,
      topFallback: [e('dir', 2, null), e('md', 1, null)],
    });
    expect(r.steps.map((s) => s.employeeId)).toEqual(['dir', 'md']);
  });

  it('is safe against a loop in the data', () => {
    const employees = all(e('a', 9, 'b'), e('b', 8, 'a'));
    const r = resolveEscalationChain({ startId: 'a', employees, enabledRanks: allOn });
    expect(r.steps.map((s) => s.employeeId)).toEqual(['b']);
  });
});
