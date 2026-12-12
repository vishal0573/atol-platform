import { Input, type InputProps } from 'antd';
import type { ClipboardEvent, ChangeEvent } from 'react';

/** Reduce anything typed or pasted (+91, 91, 0 prefix, spaces, dashes) to at most 10 national digits. */
export function toNationalDigits(raw: string): string {
  const hadPlus = raw.trim().startsWith('+');
  let d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (hadPlus && d.length > 10 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** 9876543210 -> "98765 43210". */
export const groupMobile = (d: string): string =>
  d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;

export interface PhoneInputProps extends Omit<
  InputProps,
  'value' | 'onChange' | 'prefix' | 'type' | 'defaultValue'
> {
  /** Digits (10), or 91 + 10 digits from the API; shown as "98765 43210". */
  value?: string | null;
  /** Emits the 10 national digits (or '' when empty). */
  onChange?: (value: string) => void;
}

/** Indian mobile input with a fixed +91 prefix. Validation lives in the zod schemas. */
export function PhoneInput({ value, onChange, ...props }: PhoneInputProps) {
  const digits = toNationalDigits(value ?? '');
  return (
    <Input
      inputMode="tel"
      autoComplete="tel-national"
      maxLength={11}
      {...props}
      prefix="+91"
      value={groupMobile(digits)}
      onChange={(e: ChangeEvent<HTMLInputElement>) => onChange?.(toNationalDigits(e.target.value))}
      onPaste={(e: ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();
        onChange?.(toNationalDigits(e.clipboardData.getData('text')));
      }}
    />
  );
}
