import { cleanText } from '../../../common/validation/indian-formats';

/** Alias/name comparison key: case-insensitive, trimmed, inner spaces collapsed (US-M02-01). */
export const aliasKey = (s: string): string => cleanText(s).toLowerCase();

export interface AliasProblems {
  aliases: string[];
  /** aliases equal to the location's own name (silently dropped) */
  droppedOwn: string[];
  /** same alias twice in the input (silently merged) */
  merged: string[];
}

/** Cleans an alias list: trims, collapses spaces, drops blanks, own-name and case-insensitive repeats. */
export function cleanAliases(name: string, input: readonly string[]): AliasProblems {
  const own = aliasKey(name);
  const seen = new Set<string>();
  const aliases: string[] = [];
  const droppedOwn: string[] = [];
  const merged: string[] = [];
  for (const raw of input) {
    const a = cleanText(raw);
    if (!a) continue;
    const k = aliasKey(a);
    if (k === own) {
      droppedOwn.push(a);
      continue;
    }
    if (seen.has(k)) {
      merged.push(a);
      continue;
    }
    seen.add(k);
    aliases.push(a);
  }
  return { aliases, droppedOwn, merged };
}

/** Index of name/alias keys to location ids, used by imports to resolve "Bangalore" to Bengaluru. */
export class LocationDirectory {
  private readonly byKey = new Map<
    string,
    { id: string; name: string; state: string; isActive: boolean }[]
  >();

  constructor(
    rows: readonly {
      id: string;
      name: string;
      state: string;
      aliases: string[];
      isActive: boolean;
    }[],
  ) {
    for (const r of rows) {
      for (const text of [r.name, ...r.aliases]) {
        const k = aliasKey(text);
        const list = this.byKey.get(k) ?? [];
        if (!list.some((x) => x.id === r.id))
          list.push({ id: r.id, name: r.name, state: r.state, isActive: r.isActive });
        this.byKey.set(k, list);
      }
    }
  }

  /** All locations whose name or alias matches; `state` narrows ambiguous city names. */
  resolve(text: string, state?: string) {
    const hits = this.byKey.get(aliasKey(text)) ?? [];
    if (state && hits.length > 1) {
      const narrowed = hits.filter((h) => aliasKey(h.state) === aliasKey(state));
      if (narrowed.length) return narrowed;
    }
    return hits;
  }
}
