import { decodeCursor, encodeCursor, paginate, toCursorPage } from './paginate';

describe('paginate', () => {
  it('builds the offset envelope with skip/take', async () => {
    const fetch = jest.fn().mockResolvedValue([[{ id: 1 }, { id: 2 }], 53]);
    const page = await paginate({ page: 3, pageSize: 25 }, fetch);
    expect(fetch).toHaveBeenCalledWith({ skip: 50, take: 25 });
    expect(page).toEqual({
      data: [{ id: 1 }, { id: 2 }],
      meta: { page: 3, pageSize: 25, total: 53, totalPages: 3 },
    });
  });

  it('reports one page for an empty result', async () => {
    const page = await paginate({ page: 1, pageSize: 25 }, async () => [[], 0]);
    expect(page.meta.totalPages).toBe(1);
  });
});

describe('cursor pagination', () => {
  it('round-trips and rejects garbage', () => {
    const c = encodeCursor({ id: 'a', at: 5 });
    expect(decodeCursor(c)).toEqual({ id: 'a', at: 5 });
    expect(decodeCursor('%%%')).toBeUndefined();
    expect(decodeCursor(undefined)).toBeUndefined();
  });

  it('sets nextCursor only when an extra row exists', () => {
    const more = toCursorPage([{ id: 1 }, { id: 2 }, { id: 3 }], 2, (r) => r.id);
    expect(more.data).toHaveLength(2);
    expect(decodeCursor(more.meta.nextCursor as string)).toBe(2);
    const last = toCursorPage([{ id: 1 }], 2, (r) => r.id);
    expect(last.meta).toEqual({ nextCursor: null, limit: 2 });
  });
});
