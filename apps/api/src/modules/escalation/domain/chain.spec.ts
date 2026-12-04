import { ChainPerson, mergeChain, pickTarget, pickTargets } from './chain';

const p = (employeeId: string, levelRank: number): ChainPerson => ({
  employeeId,
  name: employeeId,
  levelRank,
});
const none = new Set<string>();

describe('escalation target selection', () => {
  const full = mergeChain([p('bm', 8), p('rm', 7), p('zh', 6), p('gm', 5), p('md', 1)], []);

  it('walks BM, RM, Zonal Head, GM one step at a time', () => {
    const notified = new Set<string>();
    const order: string[] = [];
    for (const rank of [8, 7, 6, 5]) {
      const r = pickTarget(full, rank, notified);
      order.push(r.person!.employeeId);
      notified.add(r.person!.employeeId);
    }
    expect(order).toEqual(['bm', 'rm', 'zh', 'gm']);
  });

  it('skips an off or vacant level and records it', () => {
    const noRm = mergeChain([p('bm', 8), p('zh', 6), p('gm', 5)], []);
    const r = pickTarget(noRm, 7, new Set(['bm']));
    expect(r.person?.employeeId).toBe('zh');
    expect(r.skipped).toEqual([{ rank: 7, reason: 'VACANT_OR_OFF' }]);
    expect(r.exhausted).toBe(false);
  });

  it('never notifies the same person twice: advances to the next higher person', () => {
    const r = pickTarget(full, 7, new Set(['bm', 'rm']));
    expect(r.person?.employeeId).toBe('zh');
    expect(r.skipped).toEqual([]);
  });

  it('level 4 reaches a VP or the highest person when GM is off', () => {
    const chain = mergeChain([p('bm', 8), p('zh', 6), p('vp', 4)], []);
    expect(pickTarget(chain, 5, new Set(['bm', 'zh'])).person?.employeeId).toBe('vp');
  });

  it('re-notifies the highest person once the chain is exhausted', () => {
    const r = pickTarget(full, 5, new Set(['bm', 'rm', 'zh', 'gm', 'md']));
    expect(r).toMatchObject({ exhausted: true, person: { employeeId: 'md' } });
    expect(pickTarget([], 8, none)).toEqual({ person: null, skipped: [], exhausted: true });
  });

  it('merge: fallbacks only fill a rank nobody in the chain holds; the assignee is excluded', () => {
    const merged = mergeChain([p('rm', 7)], [p('bm', 8), p('rm2', 7), p('me', 8)], new Set(['me']));
    expect(merged.map((x) => x.employeeId)).toEqual(['bm', 'rm']);
  });

  it('two consecutive off or vacant levels are both skipped and both recorded', () => {
    const chain = mergeChain([p('bm', 8), p('gm', 5)], []);
    const r = pickTarget(chain, 7, new Set(['bm']));
    expect(r.person?.employeeId).toBe('gm');
    expect(r.skipped).toEqual([
      { rank: 7, reason: 'VACANT_OR_OFF' },
      { rank: 6, reason: 'VACANT_OR_OFF' },
    ]);
  });

  it('level 1 with no Branch Manager goes straight to the Regional Manager and records rank 8', () => {
    const chain = mergeChain([p('rm', 7), p('zh', 6)], []);
    const r = pickTarget(chain, 8, none);
    expect(r.person?.employeeId).toBe('rm');
    expect(r.skipped).toEqual([{ rank: 8, reason: 'VACANT_OR_OFF' }]);
  });

  it('a skip is only recorded for ranks between the wanted one and the person chosen', () => {
    const chain = mergeChain([p('bm', 8), p('rm', 7), p('zh', 6)], []);
    // the RM was already told: Zonal Head is next, nothing is "skipped" because the RM level is filled
    expect(pickTarget(chain, 7, new Set(['rm'])).skipped).toEqual([]);
  });

  it('the assignee and the backup never receive an escalation (excluded as already notified)', () => {
    const chain = mergeChain([p('bm', 8), p('rm', 7)], [], new Set(['me']));
    const r = pickTarget(chain, 8, new Set(['me', 'bm']));
    expect(r.person?.employeeId).toBe('rm');
  });

  it('a delegate standing in for a manager on leave is picked at the manager rank', () => {
    // the org resolver replaces the RM with the delegate (same level rank): the pick treats it as the RM
    const chain = mergeChain([p('bm', 8), p('rm-delegate', 7), p('zh', 6)], []);
    expect(pickTarget(chain, 7, new Set(['bm'])).person?.employeeId).toBe('rm-delegate');
  });

  it('nobody above the assignee: the pick is empty and flagged exhausted (no target)', () => {
    expect(pickTarget(mergeChain([], []), 6, none)).toMatchObject({
      person: null,
      exhausted: true,
    });
  });

  it('a branch-head fallback fills a vacant Branch Manager rank for level 1', () => {
    const chain = mergeChain([p('rm', 7)], [p('branch-head', 8)]);
    expect(pickTarget(chain, 8, none).person?.employeeId).toBe('branch-head');
  });
});

describe('ladder step with several recipient levels (Critical)', () => {
  const chain = mergeChain(
    [p('bm', 8), p('rm', 7), p('zh', 6), p('gm', 5), p('vp', 4), p('dir', 2), p('md', 1)],
    [],
  );
  const critical = [
    { rank: 5, channels: ['PUSH' as const] },
    { rank: 4, channels: ['PUSH' as const] },
    { rank: 2, channels: ['PUSH' as const, 'WHATSAPP' as const] },
  ];

  it('tells GM, VP and the added Director, the Director by push and WhatsApp', () => {
    const r = pickTargets(chain, critical, new Set(['bm', 'rm', 'zh']));
    expect(r.picked.map((x) => x.person.employeeId)).toEqual(['gm', 'vp', 'dir']);
    expect(r.picked[2]!.channels).toEqual(['PUSH', 'WHATSAPP']);
    expect(r.exhausted).toBe(false);
  });

  it('a level switched off for the vertical is skipped and the next higher one receives it', () => {
    const noGm = mergeChain([p('bm', 8), p('zh', 6), p('vp', 4), p('dir', 2)], []);
    const r = pickTargets(noGm, [{ rank: 5, channels: ['PUSH'] }], new Set(['bm', 'zh']));
    expect(r.picked.map((x) => x.person.employeeId)).toEqual(['vp']);
    expect(r.skipped).toEqual([{ rank: 5, reason: 'VACANT_OR_OFF' }]);
  });

  it('tells a person once when two ranks lead to them', () => {
    const only = mergeChain([p('vp', 4)], []);
    const r = pickTargets(
      only,
      [
        { rank: 5, channels: ['PUSH'] },
        { rank: 4, channels: ['PUSH'] },
      ],
      none,
    );
    expect(r.picked.map((x) => x.person.employeeId)).toEqual(['vp']);
  });

  it('merges channels when several wanted levels lead to the same person', () => {
    const top = mergeChain([p('bm', 8), p('md', 1)], []);
    const r = pickTargets(
      top,
      [
        { rank: 5, channels: ['PUSH'] },
        { rank: 2, channels: ['PUSH', 'WHATSAPP'] },
      ],
      new Set(['bm']),
    );
    expect(r.picked).toHaveLength(1);
    expect(r.picked[0]!.channels).toEqual(['PUSH', 'WHATSAPP']);
  });

  it('re-notifies the highest person only when nobody new is left', () => {
    const r = pickTargets(chain, critical, new Set(['bm', 'rm', 'zh', 'gm', 'vp', 'dir', 'md']));
    expect(r.exhausted).toBe(true);
    expect(r.picked).toHaveLength(1);
    expect(r.picked[0]!.person.employeeId).toBe('md');
    // every wanted level's channels are kept when the chain is exhausted (the Director's WhatsApp too)
    expect(r.picked[0]!.channels).toEqual(['PUSH', 'WHATSAPP']);
  });
});
