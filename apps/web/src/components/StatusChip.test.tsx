import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '@/i18n';
import { STATUS_MAP, statusColours } from '@/theme';
import { StatusChip } from './StatusChip';

afterEach(async () => {
  await setLanguage('en');
});

describe('StatusChip', () => {
  it('shows icon, label and the colour from the master status table', () => {
    render(<StatusChip entity="enquiry" status="rate_not_updated" />);
    const chip = screen.getByTestId('status-chip');
    expect(chip).toHaveTextContent('Rate not updated');
    expect(chip).toHaveAttribute('data-status-colour', STATUS_MAP.enquiry.rate_not_updated.colour);
    expect(chip).toHaveStyle({ borderColor: statusColours.red.solid });
    // never colour alone: an icon is rendered next to the label
    expect(chip.querySelector('[role="img"]')).not.toBeNull();
  });

  it('renders the Hindi label from the glossary', async () => {
    await setLanguage('hi');
    render(<StatusChip entity="vendor" status="blacklisted" variant="solid" />);
    expect(screen.getByTestId('status-chip')).toHaveTextContent('ब्लैकलिस्ट');
  });

  it('gives each escalation level its own icon-or-colour combination', () => {
    const combos = new Set(
      Object.values(STATUS_MAP.escalation_level).map((s) => `${s.colour}/${s.icon}`),
    );
    expect(combos.size).toBe(5);
  });
});
