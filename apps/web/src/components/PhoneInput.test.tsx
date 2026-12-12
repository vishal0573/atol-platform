import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { PhoneInput, toNationalDigits } from './PhoneInput';

function Harness({ initial = '', onValue }: { initial?: string; onValue?: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <PhoneInput
      aria-label="mobile"
      value={v}
      onChange={(n) => {
        setV(n);
        onValue?.(n);
      }}
    />
  );
}

describe('PhoneInput', () => {
  it('groups digits and emits 10 digits', async () => {
    let last = '';
    render(<Harness onValue={(v) => (last = v)} />);
    const input = screen.getByLabelText('mobile') as HTMLInputElement;
    await userEvent.type(input, '9876543210');
    expect(input.value).toBe('98765 43210');
    expect(last).toBe('9876543210');
    expect(input).toHaveAttribute('inputmode', 'tel');
    expect(input).toHaveAttribute('autocomplete', 'tel-national');
    expect(screen.getByText('+91')).toBeInTheDocument();
  });

  it('shows an API value 91XXXXXXXXXX without the country code', () => {
    render(<Harness initial="919876543210" />);
    expect((screen.getByLabelText('mobile') as HTMLInputElement).value).toBe('98765 43210');
  });

  it('strips +91 and spaces on paste', () => {
    let last = '';
    render(<Harness onValue={(v) => (last = v)} />);
    fireEvent.paste(screen.getByLabelText('mobile'), {
      clipboardData: { getData: () => '+91 98765-43210' },
    });
    expect(last).toBe('9876543210');
  });

  it('normalises prefixes', () => {
    expect(toNationalDigits('09876543210')).toBe('9876543210');
    expect(toNationalDigits('9198765432')).toBe('9198765432');
  });
});
