import { monthsBack, rankRows } from './vendor-finder.service';

const row = (firm: string, o: Partial<Parameters<typeof rankRows>[0][number]> = {}) => ({
  firm,
  lowestPaise: null as number | null,
  averagePaise: null as number | null,
  lastPaise: null as number | null,
  trips: 1,
  lastTripAt: null as Date | null,
  score: null as number | null,
  ...o,
});

describe('vendor finder ranking', () => {
  it('ranks by lowest rate ascending and puts vendors without a rate last', () => {
    const r = rankRows(
      [row('C'), row('B', { lowestPaise: 90 }), row('A', { lowestPaise: 80 })],
      'lowest',
    );
    expect(r.map((x) => x.firm)).toEqual(['A', 'B', 'C']);
  });

  it('ties go to more trips, then the more recent trip', () => {
    const r = rankRows(
      [
        row('X', { lowestPaise: 100, trips: 2, lastTripAt: new Date('2026-01-01') }),
        row('Y', { lowestPaise: 100, trips: 5, lastTripAt: new Date('2025-01-01') }),
        row('Z', { lowestPaise: 100, trips: 5, lastTripAt: new Date('2026-06-01') }),
      ],
      'lowest',
    );
    expect(r.map((x) => x.firm)).toEqual(['Z', 'Y', 'X']);
  });

  it('other sorts and no mutation of the input', () => {
    const input = [row('B', { trips: 1, score: 10 }), row('A', { trips: 9, score: 5 })];
    expect(rankRows(input, 'trips')[0]!.firm).toBe('A');
    expect(rankRows(input, 'score')[0]!.firm).toBe('B');
    expect(rankRows(input, 'name')[0]!.firm).toBe('A');
    expect(input[0]!.firm).toBe('B');
  });

  it('monthsBack crosses year boundaries', () => {
    expect(monthsBack('2026-12-15', 12)).toBe('2025-12-01');
    expect(monthsBack('2026-02-10', 3)).toBe('2025-11-01');
  });
});
