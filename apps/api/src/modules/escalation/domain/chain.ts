/**
 * Picks who is notified at an escalation level (docs/architecture/04 section 4.5, product 04 section 3). The people list
 * comes from the org resolver (`GET /org/escalation-chain/:employeeId`: off levels and vacant posts already removed,
 * leave replaced by delegates) plus branch / region / zone head fallbacks. Pure functions, unit tested.
 */
export interface ChainPerson {
  employeeId: string;
  name: string;
  /** Level.rank: 9 executive ... 8 BM, 7 RM, 6 Zonal Head, 5 GM, 4 VP ... 1 MD. */
  levelRank: number;
  mobile?: string | null;
}

export interface SkippedRank {
  rank: number;
  reason: 'VACANT_OR_OFF';
}

export interface PickResult {
  person: ChainPerson | null;
  /** Ladder ranks nobody holds (vacant or switched off) between the wanted rank and the person chosen. */
  skipped: SkippedRank[];
  /** True when nobody above the wanted rank is left: the highest person is re-notified (ESCALATION_CHAIN_EXHAUSTED). */
  exhausted: boolean;
}

/**
 * Merges the resolver's steps with fallbacks and orders by authority (rank descending = BM first). A fallback only
 * fills a rank nobody in the chain holds. A person appears once.
 */
export function mergeChain(
  steps: readonly ChainPerson[],
  fallbacks: readonly ChainPerson[],
  exclude: ReadonlySet<string> = new Set(),
): ChainPerson[] {
  const out: ChainPerson[] = [];
  const seen = new Set<string>(exclude);
  const ranks = new Set<number>();
  for (const s of steps) {
    if (seen.has(s.employeeId)) continue;
    seen.add(s.employeeId);
    ranks.add(s.levelRank);
    out.push(s);
  }
  for (const f of fallbacks) {
    if (seen.has(f.employeeId) || ranks.has(f.levelRank)) continue;
    seen.add(f.employeeId);
    ranks.add(f.levelRank);
    out.push(f);
  }
  return out
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.levelRank - a.p.levelRank || a.i - b.i)
    .map((x) => x.p);
}

/**
 * First person whose rank is the wanted `rank` or higher (smaller number) and who has not been notified for this task.
 * `people` must be ordered by authority ascending (see `mergeChain`).
 */
export function pickTarget(
  people: readonly ChainPerson[],
  rank: number,
  notified: ReadonlySet<string>,
): PickResult {
  const candidate = people.find((p) => p.levelRank <= rank && !notified.has(p.employeeId));
  if (candidate) {
    const skipped: SkippedRank[] = [];
    for (let r = rank; r > candidate.levelRank; r--) {
      if (!people.some((p) => p.levelRank === r))
        skipped.push({ rank: r, reason: 'VACANT_OR_OFF' });
    }
    return { person: candidate, skipped, exhausted: false };
  }
  const highest = [...people].sort((a, b) => a.levelRank - b.levelRank)[0] ?? null;
  return { person: highest, skipped: [], exhausted: true };
}

export type Channel = 'PUSH' | 'WHATSAPP';

export interface WantedRecipient {
  rank: number;
  channels: readonly Channel[];
}

export interface PickedRecipient {
  person: ChainPerson;
  channels: Channel[];
}

export interface PickManyResult {
  picked: PickedRecipient[];
  skipped: SkippedRank[];
  /** True when nobody new was left for any wanted rank and the highest person was re-notified. */
  exhausted: boolean;
}

/**
 * A ladder step can name several levels (for example GM, VP and Director at Critical). Each wanted rank is resolved
 * like a single one: a rank nobody holds (vacant, or switched off for the vertical) falls to the next higher person,
 * and a person is told once per task however many ranks lead to them (channels are merged). Only when no rank finds a
 * new person is the highest one re-notified (exhausted chain).
 */
export function pickTargets(
  people: readonly ChainPerson[],
  wanted: readonly WantedRecipient[],
  notified: ReadonlySet<string>,
): PickManyResult {
  const byPerson = new Map<string, PickedRecipient>();
  const skipped: SkippedRank[] = [];
  let fallback: PickedRecipient | null = null;
  for (const w of wanted) {
    const r = pickTarget(people, w.rank, notified);
    if (!r.person) continue;
    if (r.exhausted) {
      fallback ??= { person: r.person, channels: [] };
      for (const c of w.channels) if (!fallback.channels.includes(c)) fallback.channels.push(c);
      continue;
    }
    for (const sk of r.skipped) if (!skipped.some((x) => x.rank === sk.rank)) skipped.push(sk);
    const have = byPerson.get(r.person.employeeId);
    if (have) {
      for (const c of w.channels) if (!have.channels.includes(c)) have.channels.push(c);
    } else {
      byPerson.set(r.person.employeeId, { person: r.person, channels: [...w.channels] });
    }
  }
  const picked = [...byPerson.values()];
  if (picked.length) return { picked, skipped, exhausted: false };
  return { picked: fallback ? [fallback] : [], skipped, exhausted: !!fallback };
}
