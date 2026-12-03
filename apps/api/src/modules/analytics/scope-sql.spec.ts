import { fragmentToSql } from './scope-sql';

describe('fragmentToSql', () => {
  it('company scope (null fragment) is TRUE', () => {
    expect(fragmentToSql(null).sql).toBe('TRUE');
  });

  it('branch scope becomes a parameterised ANY()', () => {
    const q = fragmentToSql({ branch_id: { in: ['a', 'b'] } }, 'f');
    expect(q.sql).toContain('f.branch_id = ANY(?::uuid[])');
    expect(q.values).toEqual([['a', 'b']]);
  });

  it('own scope combined with branch scope uses OR', () => {
    const q = fragmentToSql({ OR: [{ branch_id: { in: ['a'] } }, { owner_id: { in: ['o'] } }] });
    expect(q.sql).toContain('branch_id = ANY(?::uuid[])) OR (owner_id = ANY(?::uuid[])');
  });

  it('matches nothing for an empty scope and fails closed on unknown shapes', () => {
    expect(fragmentToSql({ branch_id: { in: [] } }).sql).toContain('FALSE');
    expect(fragmentToSql({ branch_id: { contains: 'x' } }).sql).toContain('FALSE');
  });

  it('rejects unsafe column names', () => {
    expect(() => fragmentToSql({ 'x; DROP TABLE users': { in: ['a'] } })).toThrow(/Unsafe column/);
  });
});
