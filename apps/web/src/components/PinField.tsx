import { LoadingOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Button, Input, Typography } from 'antd';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';

/** Response of GET /geo/pin/:pin (alias of /pincodes/:pin). */
export interface PinLookup {
  pin: string;
  /** Master location name for this PIN when one exists, otherwise the post-office district. */
  city: string;
  district: string;
  state: string;
  /** Master location with this PIN, if any (used to pick a client's city). */
  locationId: string | null;
  lat: number | null;
  lng: number | null;
  offices: { officeName: string; lat: number | null; lng: number | null }[];
}

/** 6 digits, first digit 1-9 (same rule as the API's @IsPin). */
export const PIN_PATTERN = /^[1-9][0-9]{5}$/;

export function usePinLookup(pin: string) {
  const valid = PIN_PATTERN.test(pin);
  return useQuery({
    queryKey: ['geo', 'pin', pin],
    // An unknown PIN is an answer, not a failure: resolve to null so the form just asks for manual entry.
    queryFn: async (): Promise<PinLookup | null> => {
      try {
        return (await api.get<PinLookup>(`/geo/pin/${pin}`)).data;
      } catch (e) {
        if (toAppError(e).code === 'PIN_NOT_FOUND') return null;
        throw e;
      }
    },
    enabled: valid,
    retry: false,
    staleTime: 60 * 60_000,
  });
}

export interface PinFieldProps {
  value?: string | null;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  id?: string;
  /** Called with the lookup result when the user enters a PIN that resolves (not for the PIN the form opened with). */
  onResolved?: (r: PinLookup) => void;
  invalid?: boolean;
  disabled?: boolean;
}

/**
 * PIN input with auto-fill (ATOL-219): at 6 valid digits it looks up city, district and state and
 * hands them to `onResolved`. An unknown PIN (404 PIN_NOT_FOUND) or a failed lookup never blocks
 * the form: the user can type the details by hand.
 */
export function PinField({
  value,
  onChange,
  onBlur,
  id,
  onResolved,
  invalid,
  disabled,
}: PinFieldProps) {
  const { t } = useTranslation();
  const pin = value ?? '';
  const q = usePinLookup(pin);
  const initial = useRef(pin);
  const lastNotified = useRef<string | null>(null);

  useEffect(() => {
    if (!q.data || q.data.pin !== pin) return;
    if (pin === initial.current || lastNotified.current === pin) return;
    lastNotified.current = pin;
    onResolved?.(q.data);
  }, [q.data, pin, onResolved]);

  const err = q.isError ? toAppError(q.error) : null;
  const hintId = id ? `${id}-hint` : undefined;

  let hint: React.ReactNode = null;
  if (q.isFetching) {
    hint = (
      <Typography.Text type="secondary">
        <LoadingOutlined /> {t('pin.looking_up')}
      </Typography.Text>
    );
  } else if (q.data && q.data.pin === pin) {
    hint = (
      <Typography.Text type="success">
        {t('pin.found', { city: q.data.city, district: q.data.district, state: q.data.state })}
      </Typography.Text>
    );
  } else if (q.data === null) {
    hint = <Typography.Text type="warning">{t('pin.not_found')}</Typography.Text>;
  } else if (err) {
    hint = (
      <Typography.Text type="warning">
        {t('pin.lookup_failed')}{' '}
        <Button type="link" size="small" onClick={() => void q.refetch()}>
          {t('common.button.retry')}
        </Button>
      </Typography.Text>
    );
  } else if (pin.length > 0 && !PIN_PATTERN.test(pin) && pin.length === 6) {
    hint = <Typography.Text type="danger">{t('val.invalid_pin')}</Typography.Text>;
  }

  return (
    <div>
      <Input
        id={id}
        value={pin}
        inputMode="numeric"
        autoComplete="postal-code"
        maxLength={6}
        disabled={disabled}
        status={invalid ? 'error' : undefined}
        placeholder={t('pin.placeholder')}
        aria-describedby={hintId}
        onChange={(e) => onChange?.(e.target.value.replace(/\D/g, '').slice(0, 6))}
        onBlur={onBlur}
      />
      <div id={hintId} role="status" aria-live="polite" style={{ minHeight: 22, marginTop: 4 }}>
        {hint}
      </div>
    </div>
  );
}
