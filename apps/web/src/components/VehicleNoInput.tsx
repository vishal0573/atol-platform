import { Input, type InputProps } from 'antd';
import type { FocusEvent } from 'react';
import { normalizeRegNo } from '@/lib/validation';

export interface VehicleNoInputProps extends Omit<
  InputProps,
  'value' | 'onChange' | 'defaultValue'
> {
  value?: string | null;
  onChange?: (value: string) => void;
}

/** Vehicle registration number: upper case while typing, spaces and dashes removed on blur. */
export function VehicleNoInput({ value, onChange, onBlur, ...props }: VehicleNoInputProps) {
  return (
    <Input
      maxLength={20}
      autoCapitalize="characters"
      spellCheck={false}
      {...props}
      autoComplete="off"
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value.toUpperCase())}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        const n = normalizeRegNo(e.target.value);
        if (n !== e.target.value) onChange?.(n);
        onBlur?.(e);
      }}
    />
  );
}
