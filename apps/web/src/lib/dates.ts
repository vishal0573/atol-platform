import dayjs, { type Dayjs } from 'dayjs';
import { currentLanguage } from '@/i18n';

/** Date as `03-Dec-2026`. Month abbreviations stay Latin in both languages (design 04 s2.2). */
export function formatDate(value: string | Date | Dayjs): string {
  return dayjs(value).locale('en').format('DD-MMM-YYYY');
}

/** Picker display format: same rule as formatDate, independent of the active dayjs locale. */
export const pickerDateFormat = (v: Dayjs): string => formatDate(v);

/** Hindi day periods come from ICU (hi: सुबह 4-12, दोपहर 12-16, शाम 16-20, रात 20-4), exactly design 04 s2.3. */
const hiClock = new Intl.DateTimeFormat('hi-IN-u-nu-latn', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  dayPeriod: 'short',
});

/** 12-hour time: `10:45 am`, Hindi `सुबह 10:45` (design 04 s2.3). */
export function formatTime(value: string | Date | Dayjs): string {
  const d = dayjs(value);
  if (currentLanguage() === 'hi') {
    const parts = hiClock.formatToParts(d.toDate());
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${get('dayPeriod')} ${get('hour')}:${get('minute')}`;
  }
  return `${d.locale('en').format('h:mm')} ${d.hour() < 12 ? 'am' : 'pm'}`;
}

export function formatDateTime(value: string | Date | Dayjs): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

const hiMonth = new Intl.DateTimeFormat('hi-IN-u-nu-latn', { month: 'short', year: 'numeric' });

/**
 * Month label for chart axes and tables from a `YYYY-MM` key: `Dec 2026`, Hindi `दिस॰ 2026` (month names localised,
 * digits stay Latin). Full dates keep Latin month abbreviations (design 04 s2.2); a chart axis has no room for both.
 */
export function formatMonthYear(month: string, lang: 'en' | 'hi' = currentLanguage()): string {
  const d = dayjs(`${month}-01`);
  return lang === 'hi' ? hiMonth.format(d.toDate()) : d.locale('en').format('MMM YYYY');
}
