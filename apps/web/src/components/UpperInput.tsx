import { Input, type InputProps } from 'antd';
import type { FocusEvent } from 'react';

export interface UpperInputProps extends Omit<InputProps, 'value' | 'onChange' | 'defaultValue'> {
  value?: string | null;
  onChange?: (value: string) => void;
}

/** Upper-case identifier input (GSTIN, PAN): upper-cases while typing, trims on blur. */
export function UpperInput({ value, onChange, onBlur, ...props }: UpperInputProps) {
  return (
    <Input
      autoCapitalize="characters"
      spellCheck={false}
      {...props}
      autoComplete="off"
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value.toUpperCase())}
      onBlur={(e: FocusEvent<HTMLInputElement>) => {
        const n = e.target.value.trim();
        if (n !== e.target.value) onChange?.(n);
        onBlur?.(e);
      }}
    />
  );
}
