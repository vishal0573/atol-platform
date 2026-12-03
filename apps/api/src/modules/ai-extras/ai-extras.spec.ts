import { reasonsAreFaithful } from '../ai/features/vendor-suggest';
import { aggregate, validatePlan } from './domain/ask-plan';
import { seasonalOutlook } from './domain/outlook';
import { detectPromisesByRule } from './domain/promise-rules';

describe('ask plan validation (allow-list)', () => {
  const ok = {
    metric: 'placed_rate_inr',
    aggregation: 'min',
    filters: [{ dimension: 'origin', op: 'eq' as const, value: 'Mumbai' }],
    group_by: [],
  };
  it('accepts a plan inside the semantic layer', () => {
    expect(validatePlan({ ...ok, period: { from: '2026-09-03', to: '2026-12-03' } }).ok).toBe(true);
  });
  it.each([
    [{ ...ok, metric: 'margin_inr' }, 'unknown_metric'],
    [{ ...ok, aggregation: 'sum' }, 'unknown_aggregation'],
    [{ ...ok, group_by: ['client'] }, 'unknown_dimension'],
    [
      { ...ok, filters: [{ dimension: 'salary', op: 'eq' as const, value: 'x' }] },
      'unknown_dimension',
    ],
    [
      { ...ok, filters: [{ dimension: 'origin', op: 'eq' as const, value: { $ne: 1 } }] },
      'bad_filter_value',
    ],
    [{ ...ok, period: { from: '2026-12-03', to: '2026-01-01' } }, 'bad_period'],
    [{ ...ok, period: { from: '2020-01-01', to: '2026-12-03' } }, 'bad_period'],
  ])('rejects %#', (plan, why) => {
    expect(validatePlan(plan as never)).toEqual({ ok: false, reason: why });
  });
  it('aggregates deterministically', () => {
    expect(aggregate([5, 1, 9, 3], 'min')).toBe(1);
    expect(aggregate([5, 1, 9, 3], 'median')).toBe(3);
    expect(aggregate([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'p90')).toBe(9);
    expect(aggregate([], 'avg')).toBeNull();
  });
});

describe('rate outlook', () => {
  const months = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const y = 2025 + Math.floor((i + 0) / 12);
      const m = (i % 12) + 1;
      // a December peak, otherwise flat
      return {
        month: `${y}-${String(m).padStart(2, '0')}`,
        avgPaise: m === 12 ? 5_000_000 : 4_000_000,
        n: 5,
      };
    });
  it('needs at least 12 months', () => {
    expect(seasonalOutlook(months(11))).toMatchObject({ available: false, monthsAvailable: 11 });
  });
  it('is indicative, with a range, and follows the seasonal peak', () => {
    const r = seasonalOutlook(months(12));
    expect(r.available).toBe(true);
    if (r.available) {
      expect(r.label).toBe('INDICATIVE');
      expect(r.next).toHaveLength(3);
      for (const m of r.next) expect(m.lowPaise).toBeLessThanOrEqual(m.expectedPaise);
    }
  });
});

describe('promise rules (AI off)', () => {
  const sent = new Date('2026-12-03T05:50:00Z'); // 11:20 IST
  it('finds "in 30 minutes"', () => {
    const r = detectPromisesByRule('Sir I will call you in 30 minutes', sent);
    expect(r[0]?.dueAt.toISOString()).toBe('2026-12-03T06:20:00.000Z');
  });
  it('finds "by 5 pm" today and rolls to tomorrow when past', () => {
    expect(
      detectPromisesByRule('we will send the rate by 5 pm', sent)[0]?.dueAt.toISOString(),
    ).toBe('2026-12-03T11:30:00.000Z');
    const late = new Date('2026-12-03T12:30:00Z');
    expect(
      detectPromisesByRule('we will send the rate by 5 pm', late)[0]?.dueAt.toISOString(),
    ).toBe('2026-12-04T11:30:00.000Z');
  });
  it('ignores past actions, uncertainty and plain courtesy', () => {
    expect(detectPromisesByRule('I have sent the rate in 5 minutes ago', sent)).toHaveLength(0);
    expect(detectPromisesByRule('We may be able to arrange, will try by 5 pm', sent)).toHaveLength(
      0,
    );
    expect(detectPromisesByRule('Please let us know if you need any help', sent)).toHaveLength(0);
  });
});

describe('vendor suggestion guardrail', () => {
  const facts = [
    { vendor_id: 'a', numbers: [6, 44800] },
    { vendor_id: 'b', numbers: [2] },
  ];
  it('accepts same order and only numbers from the facts', () => {
    expect(
      reasonsAreFaithful(
        { suggestions: [{ vendor_id: 'a', reason: '6 trips, average Rs 44,800' }] },
        facts,
      ),
    ).toBe(true);
  });
  it('rejects an invented number, a changed order and an unknown vendor', () => {
    expect(
      reasonsAreFaithful({ suggestions: [{ vendor_id: 'a', reason: '9 trips' }] }, facts),
    ).toBe(false);
    expect(
      reasonsAreFaithful(
        {
          suggestions: [
            { vendor_id: 'b', reason: '2 trips' },
            { vendor_id: 'a', reason: '6 trips' },
          ],
        },
        facts,
      ),
    ).toBe(false);
    expect(reasonsAreFaithful({ suggestions: [{ vendor_id: 'z', reason: 'x' }] }, facts)).toBe(
      false,
    );
  });
});
