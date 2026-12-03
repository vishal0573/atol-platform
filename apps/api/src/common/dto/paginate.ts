import { CursorPage, Page, PageQueryDto, toPage, toSkipTake } from './pagination.dto';

/**
 * One way to build the offset-list envelope (`{ data, meta }`, doc 03 section 2).
 * `fetch` receives Prisma-style `skip/take` and returns the page rows plus the total count, e.g.
 * `paginate(query, ({ skip, take }) => prisma.$transaction([prisma.x.findMany({ where, skip, take }), prisma.x.count({ where })]))`.
 */
export async function paginate<T>(
  query: Pick<PageQueryDto, 'page' | 'pageSize'>,
  fetch: (args: { skip: number; take: number }) => Promise<readonly [T[], number]>,
): Promise<Page<T>> {
  const [rows, total] = await fetch(toSkipTake(query));
  return toPage(rows, total, query);
}

/** Opaque cursor <-> value (feeds, doc 03 section 2). Invalid input decodes to `undefined`. */
export function encodeCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

export function decodeCursor<T = unknown>(cursor: string | undefined): T | undefined {
  if (!cursor) return undefined;
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as T;
  } catch {
    return undefined;
  }
}

/**
 * Cursor envelope. Fetch `limit + 1` rows; the extra row proves there is a next page and its key becomes the cursor.
 */
export function toCursorPage<T>(
  rowsPlusOne: T[],
  limit: number,
  cursorOf: (row: T) => unknown,
): CursorPage<T> {
  const hasMore = rowsPlusOne.length > limit;
  const data = hasMore ? rowsPlusOne.slice(0, limit) : rowsPlusOne;
  const last = data[data.length - 1];
  return {
    data,
    meta: {
      nextCursor: hasMore && last !== undefined ? encodeCursor(cursorOf(last)) : null,
      limit,
    },
  };
}
