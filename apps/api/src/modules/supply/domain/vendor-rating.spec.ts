import { ratingOf, starsFromFill } from './vendor-rating';

describe('starsFromFill', () => {
  it('is null below five sent placements', () => {
    expect(starsFromFill(0, 0)).toBeNull();
    expect(starsFromFill(4, 4)).toBeNull();
    expect(starsFromFill(5, 5)).toBe(5);
  });

  it('100 sent, 90 supplied is five stars', () => {
    expect(starsFromFill(100, 90)).toBe(5);
    expect(starsFromFill(100, 89)).toBe(4);
  });

  it('band edges', () => {
    expect(starsFromFill(100, 75)).toBe(4);
    expect(starsFromFill(100, 74)).toBe(3);
    expect(starsFromFill(100, 50)).toBe(3);
    expect(starsFromFill(100, 49)).toBe(2);
    expect(starsFromFill(100, 25)).toBe(2);
    expect(starsFromFill(100, 24)).toBe(1);
    expect(starsFromFill(100, 0)).toBe(1);
  });

  it('supplied above sent is capped at a full fill', () => {
    expect(starsFromFill(10, 12)).toBe(5);
  });
});

describe('ratingOf', () => {
  it('carries the counts and fill percent', () => {
    expect(ratingOf(45, 36)).toEqual({ stars: 4, sent: 45, supplied: 36, fillPct: 80 });
  });
  it('is null when too few were sent', () => expect(ratingOf(3, 3)).toBeNull());
});
