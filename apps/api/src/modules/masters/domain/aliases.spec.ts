import { aliasKey, cleanAliases, LocationDirectory } from './aliases';

describe('aliases', () => {
  it('normalises case and spaces', () => {
    expect(aliasKey('  New   DELHI ')).toBe('new delhi');
  });
  it('drops blanks, own name and case-insensitive repeats', () => {
    const r = cleanAliases('Bengaluru', ['Bangalore', ' bangalore ', 'BENGALURU', '', 'Blr']);
    expect(r.aliases).toEqual(['Bangalore', 'Blr']);
    expect(r.droppedOwn).toEqual(['BENGALURU']);
    expect(r.merged).toEqual(['bangalore']);
  });
  it('directory resolves an alias to the canonical location and narrows by state', () => {
    const dir = new LocationDirectory([
      { id: '1', name: 'Bengaluru', state: 'Karnataka', aliases: ['Bangalore'], isActive: true },
      { id: '2', name: 'Aurangabad', state: 'Maharashtra', aliases: [], isActive: true },
      { id: '3', name: 'Aurangabad', state: 'Bihar', aliases: [], isActive: true },
    ]);
    expect(dir.resolve('bangalore').map((x) => x.id)).toEqual(['1']);
    expect(dir.resolve('Aurangabad')).toHaveLength(2);
    expect(dir.resolve('Aurangabad', 'bihar').map((x) => x.id)).toEqual(['3']);
    expect(dir.resolve('Nowhere')).toEqual([]);
  });
});
