import { OPTION_LISTS, OPTION_CODE_PATTERN, optionSeedRows } from '@atol/shared';
import { ListOption } from '@prisma/client';
import { ListOptionsService } from './list-options.service';

const row = (over: Partial<ListOption>): ListOption => ({
  id: '11111111-1111-1111-1111-111111111111',
  listKey: 'DOC_TYPE',
  code: 'RC',
  label: 'RC',
  labelHi: 'RC',
  sortOrder: 10,
  isActive: true,
  isSystem: true,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  createdBy: null,
  ...over,
});

function make(rows: ListOption[]) {
  const updates: unknown[] = [];
  const creates: unknown[] = [];
  const store = [...rows];
  const listOption = {
    findMany: jest.fn(async ({ where }: { where: { listKey?: string } }) =>
      store.filter((r) => !where?.listKey || r.listKey === where.listKey),
    ),
    findUnique: jest.fn(
      async ({
        where,
      }: {
        where: { id?: string; listKey_code?: { listKey: string; code: string } };
      }) =>
        store.find((r) =>
          where.id
            ? r.id === where.id
            : r.listKey === where.listKey_code?.listKey && r.code === where.listKey_code?.code,
        ) ?? null,
    ),
    aggregate: jest.fn(async () => ({ _max: { sortOrder: 50 } })),
    createMany: jest.fn(async () => ({ count: 0 })),
  };
  const audited = {
    listOption: {
      create: jest.fn(async (a: { data: unknown }) => {
        creates.push(a.data);
        return { id: 'new', ...(a.data as object) };
      }),
      update: jest.fn(async (a: { where: { id: string }; data: unknown }) => {
        updates.push(a);
        const cur = store.find((r) => r.id === a.where.id)!;
        Object.assign(cur, a.data);
        return cur;
      }),
    },
  };
  const svc = new ListOptionsService({ listOption, audited } as never);
  return { svc, updates, creates, listOption };
}

const user = { id: 'u1' } as never;

describe('catalogue', () => {
  it('has unique list keys and valid, unique codes that fit the columns', () => {
    expect(new Set(OPTION_LISTS.map((l) => l.key)).size).toBe(OPTION_LISTS.length);
    const rows = optionSeedRows();
    expect(new Set(rows.map((r) => `${r.listKey}/${r.code}`)).size).toBe(rows.length);
    for (const r of rows) {
      expect(r.code).toMatch(OPTION_CODE_PATTERN);
      expect(r.label.length).toBeLessThanOrEqual(120);
      expect(r.labelHi.length).toBeLessThanOrEqual(120);
    }
    expect(rows.filter((r) => r.listKey === 'STATE')).toHaveLength(36);
  });
});

describe('ListOptionsService rules', () => {
  it('seeds with skipDuplicates so admin edits are never overwritten', async () => {
    const { svc, listOption } = make([]);
    await svc.seed();
    expect(listOption.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
  });

  it('refuses to add a value to a fixed list', async () => {
    const { svc } = make([]);
    await expect(
      svc.create({ listKey: 'PRIORITY', code: 'LOW', label: 'Low', labelHi: 'कम' }, user),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('rejects an unknown list and a duplicate code', async () => {
    const { svc } = make([row({ listKey: 'MATERIAL', code: 'CEMENT', isSystem: false })]);
    await expect(
      svc.create({ listKey: 'NOPE', code: 'AA', label: 'x', labelHi: 'x' }, user),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      svc.create({ listKey: 'MATERIAL', code: 'CEMENT', label: 'x', labelHi: 'x' }, user),
    ).rejects.toMatchObject({ code: 'DUPLICATE' });
  });

  it('adds to an open list at the end', async () => {
    const { svc, creates } = make([]);
    await svc.create({ listKey: 'MATERIAL', code: 'COKE', label: 'Coke', labelHi: 'कोक' }, user);
    expect(creates[0]).toMatchObject({ sortOrder: 60, isSystem: false, createdBy: 'u1' });
  });

  it('cannot hide a value of a fixed list but can relabel it', async () => {
    const { svc, updates } = make([row({ listKey: 'PRIORITY', code: 'NORMAL' })]);
    await expect(svc.update(row({}).id, { isActive: false })).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    await svc.update(row({}).id, { label: 'Regular' });
    expect(updates).toHaveLength(1);
  });

  it('can hide a system value of an open list but never changes its code', async () => {
    const { svc, updates } = make([row({})]);
    await svc.update(row({}).id, { isActive: false, code: 'HACK' } as never);
    const data = (updates[0] as { data: Record<string, unknown> }).data;
    expect(data).toEqual({ isActive: false });
    expect(data.code).toBeUndefined();
  });

  it('assertCode accepts active codes and an unchanged hidden one, rejects others', async () => {
    const { svc } = make([row({ code: 'RC' }), row({ id: '2', code: 'OLD', isActive: false })]);
    await expect(svc.assertCode('DOC_TYPE', 'RC', 'docType')).resolves.toBeUndefined();
    await expect(svc.assertCode('DOC_TYPE', 'OLD', 'docType')).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    await expect(svc.assertCode('DOC_TYPE', 'OLD', 'docType', 'OLD')).resolves.toBeUndefined();
    await expect(svc.assertCode('DOC_TYPE', 'ZZ', 'docType')).rejects.toBeDefined();
  });

  it('resolves a state name case-insensitively to its stored spelling', async () => {
    const { svc } = make([
      row({ listKey: 'STATE', code: 'GOA', label: 'Goa', isSystem: false }),
      row({ id: '3', listKey: 'STATE', code: 'ASSAM', label: 'Assam', isActive: false }),
    ]);
    await expect(svc.resolveStateName('goa')).resolves.toBe('Goa');
    await expect(svc.resolveStateName('Assam')).rejects.toBeDefined();
    await expect(svc.resolveStateName('Assam', 'state', 'Assam')).resolves.toBe('Assam');
  });

  it('reorder renumbers 10, 20, 30 and rejects foreign ids', async () => {
    const a = row({ id: '00000000-0000-0000-0000-00000000000a', code: 'A', sortOrder: 10 });
    const b = row({ id: '00000000-0000-0000-0000-00000000000b', code: 'B', sortOrder: 20 });
    const { svc, updates } = make([a, b]);
    await svc.reorder({ listKey: 'DOC_TYPE', ids: [b.id, a.id] });
    expect(updates).toHaveLength(2);
    await expect(
      svc.reorder({ listKey: 'DOC_TYPE', ids: ['00000000-0000-0000-0000-0000000000ff'] }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });
});
