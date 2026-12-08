import {
  metricCondition,
  outcomeOf,
  pctWithinTimer,
  roundMinutes,
  toResponseRow,
} from './wa-response';

const d = (m: number) => new Date(Date.UTC(2026, 2, 10, 5, m));

describe('WhatsApp response metrics (US-M17-10)', () => {
  describe('outcomeOf (within timer / late / unanswered)', () => {
    it('is within the timer when the reply is at or before the due time', () => {
      expect(
        outcomeOf({ firstRespondedAt: d(15), firstResponseDueAt: d(15), status: 'REPLIED' }),
      ).toBe('WITHIN');
      expect(
        outcomeOf({ firstRespondedAt: d(10), firstResponseDueAt: d(15), status: 'RESOLVED' }),
      ).toBe('WITHIN');
    });
    it('is late one millisecond after the due time', () => {
      const due = d(15);
      expect(
        outcomeOf({
          firstRespondedAt: new Date(due.getTime() + 1),
          firstResponseDueAt: due,
          status: 'REPLIED',
        }),
      ).toBe('LATE');
    });
    it('counts a waiting conversation without reply as unanswered, a resolved one as closed', () => {
      expect(outcomeOf({ firstRespondedAt: null, firstResponseDueAt: d(15), status: 'NEW' })).toBe(
        'UNANSWERED',
      );
      expect(
        outcomeOf({ firstRespondedAt: null, firstResponseDueAt: d(15), status: 'ASSIGNED' }),
      ).toBe('UNANSWERED');
      expect(
        outcomeOf({ firstRespondedAt: null, firstResponseDueAt: d(15), status: 'RESOLVED' }),
      ).toBe('CLOSED');
    });
  });

  describe('pctWithinTimer', () => {
    it('divides by replied plus overdue unanswered, one decimal', () => {
      expect(pctWithinTimer(1, 4, 2)).toBe(16.7);
      expect(pctWithinTimer(3, 3, 0)).toBe(100);
      expect(pctWithinTimer(0, 2, 0)).toBe(0);
    });
    it('is null when nothing is due yet', () => {
      expect(pctWithinTimer(0, 0, 0)).toBeNull();
    });
  });

  it('rounds the median to one decimal and keeps null', () => {
    expect(roundMinutes(24.96)).toBe(25);
    expect(roundMinutes(12.34)).toBe(12.3);
    expect(roundMinutes(null)).toBeNull();
  });

  it('maps an aggregate row, with a null median for a group without replies', () => {
    const row = toResponseRow({
      g_person: 0,
      g_branch: 1,
      person_id: 'p',
      branch_id: null,
      conversations: 3,
      replied: 0,
      within_timer: 0,
      unanswered: 3,
      overdue_unanswered: 0,
      median_min: null,
    });
    expect(row).toEqual({
      conversations: 3,
      replied: 0,
      withinTimer: 0,
      unanswered: 3,
      medianFirstReplyMin: null,
      pctWithinTimer: null,
    });
  });

  it('builds a static condition for each drill-down metric', () => {
    for (const m of ['all', 'replied', 'within', 'late', 'unanswered'] as const) {
      const c = metricCondition(m);
      expect(c.values).toEqual([]);
    }
    expect(metricCondition('unanswered').sql).toContain("'NEW', 'ASSIGNED'");
    expect(metricCondition('late').sql).toContain('>');
  });
});
