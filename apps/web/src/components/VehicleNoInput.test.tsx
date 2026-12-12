import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { VehicleNoInput } from './VehicleNoInput';
import { UpperInput } from './UpperInput';

function H({ C }: { C: typeof VehicleNoInput | typeof UpperInput }) {
  const [v, setV] = useState('');
  return <C aria-label="f" value={v} onChange={setV} />;
}

describe('VehicleNoInput', () => {
  it('upper-cases and strips spaces/dashes on blur', async () => {
    render(<H C={VehicleNoInput} />);
    const input = screen.getByLabelText('f') as HTMLInputElement;
    await userEvent.type(input, 'mh12 ab-1234');
    expect(input.value).toBe('MH12 AB-1234');
    await userEvent.tab();
    expect(input.value).toBe('MH12AB1234');
    expect(input).toHaveAttribute('autocomplete', 'off');
  });
});

describe('UpperInput', () => {
  it('upper-cases and trims on blur', async () => {
    render(<H C={UpperInput} />);
    const input = screen.getByLabelText('f') as HTMLInputElement;
    await userEvent.type(input, ' abcde1234f ');
    await userEvent.tab();
    expect(input.value).toBe('ABCDE1234F');
  });
});
