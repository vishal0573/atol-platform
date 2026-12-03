import { Prisma } from '@prisma/client';

type Frag = Record<string, unknown> | null;

const IDENT = /^[a-z_][a-z0-9_]*$/;

/**
 * Turns the Prisma `where` fragment that `ScopeService.fragment()` builds into a SQL condition, so raw aggregate queries
 * apply exactly the same data scope as every Prisma query (company / zone / region / branch / team / own). Register the
 * rule with the SQL column names (`{ branch: 'branch_id', owner: 'owner_id' }`): the fragment keys are then the columns.
 * Handles only the shapes `buildScopeWhere` produces (`{col:{in:[...]}}`, `OR`, the match-nothing `{id:{in:[]}}`) and
 * fails closed on anything else.
 */
export function fragmentToSql(frag: Frag, alias?: string): Prisma.Sql {
  if (frag === null) return Prisma.sql`TRUE`;
  const col = (name: string): Prisma.Sql => {
    if (!IDENT.test(name)) throw new Error(`Unsafe column "${name}" in scope fragment`);
    return Prisma.raw(alias ? `${alias}.${name}` : name);
  };
  const parts: Prisma.Sql[] = [];
  for (const [key, value] of Object.entries(frag)) {
    if (key === 'OR' && Array.isArray(value)) {
      const any = value.map((v) => fragmentToSql(v as Frag, alias));
      parts.push(any.length ? Prisma.sql`(${Prisma.join(any, ' OR ')})` : Prisma.sql`FALSE`);
    } else if (key === 'AND' && Array.isArray(value)) {
      const all = value.map((v) => fragmentToSql(v as Frag, alias));
      parts.push(all.length ? Prisma.sql`(${Prisma.join(all, ' AND ')})` : Prisma.sql`TRUE`);
    } else if (
      value &&
      typeof value === 'object' &&
      Array.isArray((value as { in?: unknown }).in)
    ) {
      const ids = (value as { in: string[] }).in;
      parts.push(ids.length ? Prisma.sql`${col(key)} = ANY(${ids}::uuid[])` : Prisma.sql`FALSE`);
    } else if (value && typeof value === 'object' && 'equals' in value) {
      parts.push(Prisma.sql`${col(key)} = ${(value as { equals: string }).equals}::uuid`);
    } else {
      parts.push(Prisma.sql`FALSE`);
    }
  }
  return parts.length ? Prisma.sql`(${Prisma.join(parts, ' AND ')})` : Prisma.sql`TRUE`;
}
