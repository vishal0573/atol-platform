import { act, fireEvent, render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { RevealSecretModal } from '@/components/SecretReveal';

const reveal = vi.fn();
const onClose = vi.fn();

const ui = () => (
  <AntdApp>
    <RevealSecretModal
      open
      title="Password of sales@atol.local"
      requirePassword
      reveal={reveal}
      onClose={onClose}
    />
  </AntdApp>
);

const submit = async (pw: string) => {
  fireEvent.change(screen.getByLabelText('Enter your password to continue'), {
    target: { value: pw },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
  });
};

describe('RevealSecretModal', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    reveal.mockReset();
    onClose.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('asks for the password, shows the secret with the eye on, then clears it after 30 seconds', async () => {
    reveal.mockResolvedValue('mailbox-pass-xyz');
    render(ui());
    expect(screen.getByRole('button', { name: 'Show' })).toBeDisabled();
    await submit('Admin@12345');
    expect(reveal).toHaveBeenCalledWith('Admin@12345');
    const field = screen.getByLabelText('Saved value') as HTMLInputElement;
    expect(field.value).toBe('mailbox-pass-xyz');
    expect(field.type).toBe('text'); // eye on
    expect(screen.getByRole('button', { name: /Copy/ })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000);
    });
    expect(screen.queryByDisplayValue('mailbox-pass-xyz')).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the message for a wrong password and keeps the secret hidden', async () => {
    reveal.mockRejectedValue(new AppError({ status: 422, code: 'REAUTH_FAILED' }));
    render(ui());
    await submit('nope');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your password is incorrect.');
    expect(screen.queryByLabelText('Saved value')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Enter your password to continue')).toHaveValue('');
  });

  it('shows the throttle message when too many tries', async () => {
    reveal.mockRejectedValue(new AppError({ status: 429, code: 'RATE_LIMITED' }));
    render(ui());
    await submit('x');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many tries/);
  });
});
