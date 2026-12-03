import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/dates';

interface Props {
  value?: string | null;
  onChange?: (v: string | undefined) => void;
  onBlur?: () => void;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Earliest selectable day (default today). */
  min?: Dayjs;
}

const DISPLAY = 'DD-MMM-YYYY';

/** Date and time (ISO string in the form, local time on screen). Past days are disabled. */
export function DateTimeInput({ value, onChange, onBlur, id, invalid, disabled, min }: Props) {
  const { t } = useTranslation();
  const floor = (min ?? dayjs()).startOf('day');
  return (
    <DatePicker
      id={id}
      showTime={{ format: 'hh:mm a', use12Hours: true, minuteStep: 5 }}
      format={(v) => formatDateTime(v)}
      value={value ? dayjs(value) : null}
      onChange={(d) => onChange?.(d ? d.toISOString() : undefined)}
      onBlur={onBlur}
      disabledDate={(d) => d.isBefore(floor)}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      placeholder={t('enq.pick.date_time')}
      style={{ width: '100%' }}
      needConfirm={false}
    />
  );
}

/** Date only, kept as `YYYY-MM-DD`. */
export function DateInput({ value, onChange, onBlur, id, invalid, disabled, min }: Props) {
  const { t } = useTranslation();
  const floor = (min ?? dayjs()).startOf('day');
  return (
    <DatePicker
      id={id}
      format={DISPLAY}
      value={value ? dayjs(value) : null}
      onChange={(d) => onChange?.(d ? d.format('YYYY-MM-DD') : undefined)}
      onBlur={onBlur}
      disabledDate={(d) => d.isBefore(floor)}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      placeholder={t('enq.pick.date')}
      style={{ width: '100%' }}
    />
  );
}
