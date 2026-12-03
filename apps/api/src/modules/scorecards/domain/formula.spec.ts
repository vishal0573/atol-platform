import {
  EMPTY_VENDOR,
  EMPTY_WORK,
  composite,
  median,
  pctValue,
  rankSubjects,
  ratingValue,
  rollUp,
  speedValue,
  vendorMeasures,
  workMeasures,
} from './formula';

describe('score formula', () => {
  it('turns counts into percentages with one decimal and null for an empty whole', () => {
    expect(pctValue(50, 80)).toBe(62.5);
    expect(pctValue(30, 80)).toBe(37.5);
    expect(pctValue(1, 3)).toBe(33.3);
    expect(pctValue(0, 0)).toBeNull();
  });

  it('maps stars to 0-100 and speed to a linear band', () => {
    expect(ratingValue(1)).toBe(0);
    expect(ratingValue(3)).toBe(50);
    expect(ratingValue(4.5)).toBe(87.5);
    expect(ratingValue(null)).toBeNull();
    expect(speedValue(300)).toBe(100);
    expect(speedValue(60)).toBe(100);
    expect(speedValue(7200)).toBe(0);
    // halfway between 300 s and 7200 s = 3750 s
    expect(speedValue(3750)).toBe(50);
    expect(speedValue(null)).toBeNull();
  });

  it('weights only the measures that have data and re-normalises (hand calculation)', () => {
    const weights = { a: 25, b: 25, c: 20, d: 30 };
    // all present: (25*100 + 25*80 + 20*50 + 30*0) / 100 = 55
    expect(composite(weights, { a: 100, b: 80, c: 50, d: 0 }).score).toBe(55);
    // d missing: (2500 + 2000 + 1000) / 70 = 78.571..
    const r = composite(weights, { a: 100, b: 80, c: 50, d: null });
    expect(r.score).toBe(78.57);
    expect(r.effectiveWeights).toEqual({ a: 35.7, b: 35.7, c: 28.6 });
    expect(composite(weights, { a: null, b: null, c: null, d: null }).score).toBeNull();
    // a zero weight never counts
    expect(composite({ a: 0, b: 100 }, { a: 10, b: 40 }).score).toBe(40);
  });

  it('scores an employee from counts', () => {
    const m = workMeasures({
      ...EMPTY_WORK,
      tasks: 120,
      ackEligible: 100,
      ackOnTime: 90,
      breaches: 12,
      requirements: 40,
      quoted3Plus: 30,
      placed: 20,
      partial: 2,
      failed: 3,
      ratingSum: 9,
      ratingN: 2,
    });
    expect(m).toEqual({
      ackOnTime: 90,
      slaCompliance: 90,
      quoteCollection: 75,
      placementSuccess: 80,
      rateSentInTime: null,
      clientRating: 87.5,
    });
    const weights = {
      ackOnTime: 25,
      slaCompliance: 25,
      quoteCollection: 15,
      placementSuccess: 20,
      rateSentInTime: 10,
      clientRating: 5,
    };
    // (25*90 + 25*90 + 15*75 + 20*80 + 5*87.5) / 90 = 7662.5 / 90 = 85.14 (rate sent in time has no data and is left out)
    expect(composite(weights, m).score).toBe(85.14);
  });

  it('scores a vendor: quoted 50 of 80, reliability 8 of 10 trips', () => {
    const m = vendorMeasures({
      ...EMPTY_VENDOR,
      received: 80,
      quoted: 50,
      medianResponseSec: 3750,
      trips: 8,
      backedOut: 2,
      comparable: 20,
      competitive: 15,
    });
    expect(m).toEqual({
      quotedRate: 62.5,
      responseSpeed: 50,
      reliability: 80,
      priceCompetitiveness: 75,
      clientRating: null,
    });
    // (30*62.5 + 20*50 + 30*80 + 15*75) / 95 = 6400 / 95 = 67.37 (no client rating yet)
    const s = composite(
      {
        quotedRate: 30,
        responseSpeed: 20,
        reliability: 30,
        priceCompetitiveness: 15,
        clientRating: 5,
      },
      m,
    ).score;
    expect(s).toBe(67.37);
  });

  it('ranks by score, then volume, with shared ranks and unranked subjects', () => {
    const ranks = rankSubjects([
      { id: 'a', score: 80, volume: 10 },
      { id: 'b', score: 90, volume: 5 },
      { id: 'c', score: 80, volume: 30 },
      { id: 'd', score: null, volume: 0 },
      { id: 'e', score: 80, volume: 10 },
    ]);
    expect(ranks.get('b')).toBe(1);
    expect(ranks.get('c')).toBe(2); // same score as a and e, more volume
    expect(ranks.get('a')).toBe(3);
    expect(ranks.get('e')).toBe(3); // equal score and volume share the rank
    expect(ranks.get('d')).toBeNull();
  });

  it('rolls branches up by sample size', () => {
    expect(
      rollUp([
        { score: 80, sampleSize: 10 },
        { score: 60, sampleSize: 30 },
        { score: null, sampleSize: 0 },
      ]),
    ).toEqual({ score: 65, sampleSize: 40 });
    expect(rollUp([{ score: null, sampleSize: 0 }])).toEqual({ score: null, sampleSize: 0 });
  });

  it('medians', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
