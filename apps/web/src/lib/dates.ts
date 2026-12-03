import dayjs, { type Dayjs } from 'dayjs';
import { currentLanguage } from '@/i18n';

/** Date as `03-Dec-2026`. Month abbreviations stay Latin in both languages (design 04 s2.2). */
export function formatDate(value: string | Date | Dayjs): string {
  return dayjs(value).locale('en').format('DD-MMM-YYYY');
}

/** Picker display format: same rule as formatDate, independent of the active dayjs locale. */
export const pickerDateFormat = (v: Dayjs): string => formatDate(v);

/** 12-hour time: `10:45 am`, Hindi `सुबह 10:45` (design 04 s2.3). */
export function formatTime(value: string | Date | Dayjs): string {
  const d = dayjs(value);
  const h = d.hour();
  const clock = d.locale('en').format('h:mm');
  if (currentLanguage() === 'hi') {
    const period =
      h >= 4 && h < 12 ? 'सुबह' : h >= 12 && h < 16 ? 'दोपहर' : h >= 16 && h < 20 ? 'शाम' : 'रात';
    return `${period} ${clock}`;
  }
  return `${clock} ${h < 12 ? 'am' : 'pm'}`;
}

export function formatDateTime(value: string | Date | Dayjs): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}
