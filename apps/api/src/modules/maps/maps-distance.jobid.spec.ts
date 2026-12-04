import { distanceJobId } from './maps-distance.service';

describe('distanceJobId', () => {
  const at = (iso: string) => new Date(iso);

  it('dedupes normal lookups per route and day', () => {
    expect(distanceJobId('r1', false, at('2026-12-05T08:00:00Z'))).toBe(
      distanceJobId('r1', false, at('2026-12-05T20:59:00Z')),
    );
  });

  it('lets a forced refresh run again later the same day, once per minute', () => {
    const a = distanceJobId('r1', true, at('2026-12-05T08:00:10Z'));
    expect(a).toBe(distanceJobId('r1', true, at('2026-12-05T08:00:50Z')));
    expect(a).not.toBe(distanceJobId('r1', true, at('2026-12-05T08:01:00Z')));
    expect(a).not.toContain(':');
  });
});
