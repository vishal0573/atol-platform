import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatInr } from '@atol/shared';
import { RateCell } from './RateCell';

describe('RateCell', () => {
  it('formats paise with Indian digit grouping via formatInr', () => {
    render(<RateCell paise={12500000} />);
    expect(screen.getByText(formatInr(12500000))).toBeInTheDocument();
    expect(screen.getByText('₹1,25,000')).toBeInTheDocument();
  });

  it('can show paise', () => {
    render(<RateCell paise={12345050} showPaise />);
    expect(screen.getByText('₹1,23,450.50')).toBeInTheDocument();
  });

  it('shows a dash when the server removed the value', () => {
    render(<RateCell paise={null} />);
    expect(screen.getByText('-')).toBeInTheDocument();
  });
});
