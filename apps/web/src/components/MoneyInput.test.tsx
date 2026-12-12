import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MoneyInput, groupIndian } from './MoneyInput';

describe('MoneyInput', () => {
  it('groups Indian style', () => {
    expect(groupIndian('125000')).toBe('1,25,000');
    expect(groupIndian('1234567.5')).toBe('12,34,567.5');
    expect(groupIndian('999')).toBe('999');
  });

  it('shows the rupee prefix, formats and emits a number', async () => {
    let last: number | null = null;
    function H() {
      const [v, setV] = useState<number | null>(null);
      return (
        <MoneyInput
          aria-label="rate"
          value={v}
          onChange={(n) => {
            setV(n);
            last = n;
          }}
        />
      );
    }
    render(<H />);
    const input = screen.getByLabelText('rate') as HTMLInputElement;
    await userEvent.type(input, '125000');
    expect(input.value).toBe('1,25,000');
    expect(last).toBe(125000);
    expect(screen.getByText('₹')).toBeInTheDocument();
    expect(input).toHaveAttribute('inputmode', 'decimal');
  });
});
