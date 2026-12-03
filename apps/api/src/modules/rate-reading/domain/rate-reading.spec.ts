import { evaluateOutlier } from './outlier';
import { parseRateMessage } from './rate-parser';

const rupees = (t: string) => parseRateMessage(t).rates[0]?.rupees;

describe('parseRateMessage', () => {
  it.each([
    ['rate 42000 loading extra', 42000],
    ['Rate 42,000 loading extra', 42000],
    ['32 ft mumbai delhi 45000 kal subah tak 2 gaadi', 45000],
    ['Mumbai-Delhi 32 ft 45k', 45000],
    ['rs 38500/-', 38500],
    ['₹ 52,000', 52000],
    ['rate 23.5k', 23500],
    ['45 hazar', 45000],
    ['dedh lakh', 150000],
    ['sava lakh', 125000],
    ['dhai hazar', 2500],
    ['pachpan hazar', 55000],
    ['saadhe paintalis hazar', 45500],
    ['do lakh pachas hazar', 250000],
    ['भाव ४२००० लोडिंग एक्स्ट्रा', 42000],
    ['पचपन हजार', 55000],
    ['bhav 41000 final', 41000],
  ])('reads "%s" as %i rupees', (text, want) => {
    expect(rupees(text)).toBe(want);
  });

  it('never reads a vehicle count after a rate word as a rate in thousands ("12 gaadi")', () => {
    const r = parseRateMessage('rate 42000, 12 gaadi available');
    expect(r.rates.map((x) => x.rupees)).toEqual([42000]);
    expect(r.ambiguous).toBe(false);
    expect(parseRateMessage('rate 15 trucks').rates).toHaveLength(0);
  });

  it('keeps remarks and quantity', () => {
    const r = parseRateMessage('rate 42000 loading extra 2 gaadi');
    expect(r.rates[0]?.rupees).toBe(42000);
    expect(r.remarks).toMatch(/loading extra/);
    expect(r.qty).toBe(2);
  });

  it('does not read vehicle numbers, phone numbers, sizes or distances as a rate', () => {
    expect(parseRateMessage('MH04AB1234 driver 9876543210').rates).toHaveLength(0);
    expect(parseRateMessage('32 ft truck available').rates).toHaveLength(0);
    expect(parseRateMessage('distance 1400 km').rates).toHaveLength(0);
    expect(parseRateMessage('20 ton maal ready').rates).toHaveLength(0);
  });

  it('detects "not available" in English and Hinglish', () => {
    expect(parseRateMessage('Bhai aaj gaadi nahi hai').notAvailable).toBe(true);
    expect(parseRateMessage('NA').notAvailable).toBe(true);
    expect(parseRateMessage('गाड़ी नहीं है').notAvailable).toBe(true);
  });

  it('is ambiguous when two different amounts appear and picks none by itself', () => {
    const r = parseRateMessage('Mumbai Bangalore 23500 aur Mumbai Delhi 45000');
    expect(r.ambiguous).toBe(true);
    expect(r.rates.map((x) => x.rupees).sort()).toEqual([23500, 45000]);
  });

  it('drops amounts outside 1,000 to 10,00,000', () => {
    // a small bare number after the word rate is read as thousands, with low confidence
    expect(parseRateMessage('rate 45').rates[0]).toMatchObject({ rupees: 45000, confidence: 0.5 });
    expect(parseRateMessage('rate 12000000').rates).toHaveLength(0);
  });

  it('returns nothing for empty text', () => {
    expect(parseRateMessage('')).toMatchObject({ rates: [], notAvailable: false });
    expect(parseRateMessage(null).rates).toEqual([]);
  });
});

describe('evaluateOutlier (3-month benchmark)', () => {
  const s = { warnPct: 25, strongPct: 50, minSample: 5, lowSampleBelow: 3 };
  const ref = (avg: number, n: number) => ({ avgPaise: avg * 100, n });

  it('is NONE inside the warn band', () => {
    expect(evaluateOutlier(44_000 * 100, ref(40_000, 8), s)).toMatchObject({
      level: 'NONE',
      variancePct: 10,
    });
  });
  it('warns at 25 percent high and low', () => {
    expect(evaluateOutlier(50_000 * 100, ref(40_000, 8), s)).toMatchObject({
      level: 'WARN',
      direction: 'HIGH',
    });
    expect(evaluateOutlier(30_000 * 100, ref(40_000, 8), s)).toMatchObject({
      level: 'WARN',
      direction: 'LOW',
    });
  });
  it('is STRONG at 50 percent', () => {
    expect(evaluateOutlier(60_000 * 100, ref(40_000, 8), s).level).toBe('STRONG');
    expect(evaluateOutlier(20_000 * 100, ref(40_000, 8), s)).toMatchObject({
      level: 'STRONG',
      direction: 'LOW',
    });
  });
  it('shows low sample under 3 placements and never flags', () => {
    expect(evaluateOutlier(90_000 * 100, ref(40_000, 2), s).level).toBe('LOW_SAMPLE');
  });
  it('between 3 and 5 placements only a strong deviation warns', () => {
    expect(evaluateOutlier(52_000 * 100, ref(40_000, 4), s).level).toBe('LOW_SAMPLE');
    expect(evaluateOutlier(70_000 * 100, ref(40_000, 4), s).level).toBe('WARN');
  });
  it('says no benchmark without history', () => {
    expect(evaluateOutlier(40_000 * 100, null, s).level).toBe('NO_BENCHMARK');
  });
});
