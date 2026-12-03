import dayjs from 'dayjs';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { formatTime } from './dates';

const at = (h: number, m = 0) => dayjs(new Date(2026, 11, 3, h, m));

describe('formatTime', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });
  it('English uses am / pm', () => {
    expect(formatTime(at(10, 45))).toBe('10:45 am');
    expect(formatTime(at(18, 0))).toBe('6:00 pm');
  });
  it('Hindi uses the day periods of design 04 s2.3', async () => {
    await i18n.changeLanguage('hi');
    expect(formatTime(at(10, 45))).toBe('सुबह 10:45');
    expect(formatTime(at(13, 30))).toBe('दोपहर 1:30');
    expect(formatTime(at(18, 0))).toBe('शाम 6:00');
    expect(formatTime(at(21, 15))).toBe('रात 9:15');
    expect(formatTime(at(3, 59))).toBe('रात 3:59');
  });
});
