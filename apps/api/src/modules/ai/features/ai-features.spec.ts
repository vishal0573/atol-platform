import { briefingIsFaithful, BriefingFacts } from './briefing';
import { detectScript, preservesFacts } from './translate';
import { draftIsSafe } from './draft-reply';

const facts: BriefingFacts = {
  date: '2026-12-03',
  openEnquiries: 12,
  openPlacements: 5,
  overdueTasks: 2,
  redItems: [{ ref: 'ENQ-2026-000123', issue: 'quote overdue', overdueMinutes: 45, level: 1 }],
  unansweredEmails: [{ ref: 'EML-1', subject: 'Rate', waitingHours: 6 }],
  emailsOverdue: 1,
  emailsDueToday: 3,
  unusualRates: [],
};

describe('translation guardrails', () => {
  it('keeps numbers, ids and tokens', () => {
    expect(
      preservesFacts(
        'Truck PL-1042 arrives at 18:30, rate 18000',
        'ट्रक PL-1042 18:30 बजे, रेट 18000',
      ),
    ).toBe(true);
    expect(preservesFacts('rate 18000', 'रेट 19000')).toBe(false);
    expect(preservesFacts('call <PHONE_1>', 'कॉल करें')).toBe(false);
  });

  it('detects the script of the input', () => {
    expect(detectScript('Need two trucks')).toBe('en');
    expect(detectScript('दो ट्रक चाहिए')).toBe('hi');
  });
});

describe('briefing numeric fidelity', () => {
  const base = { language: 'en' as const, headline: 'Calm day', sections: [] };

  it('accepts text built only from the facts', () => {
    expect(
      briefingIsFaithful(
        {
          ...base,
          headline: '2 overdue tasks',
          sections: [
            {
              title: 'Now',
              bullets: [{ text: 'ENQ-2026-000123 is 45 minutes late', refs: ['ENQ-2026-000123'] }],
            },
          ],
        },
        facts,
      ),
    ).toBe(true);
  });

  it('rejects an invented number or an unknown reference', () => {
    expect(briefingIsFaithful({ ...base, headline: '777 overdue tasks' }, facts)).toBe(false);
    expect(
      briefingIsFaithful(
        {
          ...base,
          sections: [{ title: 'Now', bullets: [{ text: 'late', refs: ['ENQ-2026-999999'] }] }],
        },
        facts,
      ),
    ).toBe(false);
  });
});

describe('draft guardrails', () => {
  const ok = {
    body: 'Thank you. We will revert shortly.',
    language: 'en' as const,
    assumptions: [],
  };

  it('blocks banned commitments the input never mentioned', () => {
    expect(draftIsSafe({ ...ok, body: 'We guarantee delivery by 6 pm.' }, [], 'please quote')).toBe(
      false,
    );
    expect(draftIsSafe(ok, [], 'please quote')).toBe(true);
  });

  it('blocks invented personal data tokens', () => {
    expect(draftIsSafe({ ...ok, body: 'Call <PHONE_9>' }, ['<PHONE_1>'], 'x')).toBe(false);
    expect(draftIsSafe({ ...ok, body: 'Call <PHONE_1>' }, ['<PHONE_1>'], 'x')).toBe(true);
  });
});
