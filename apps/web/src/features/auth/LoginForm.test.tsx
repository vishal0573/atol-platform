import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { LoginForm } from './LoginForm';
import { isLoginIdentifier, normaliseIdentifier } from './schemas';

const setup = (
  onLogin: (i: { identifier: string; password: string }) => Promise<void> = vi
    .fn()
    .mockResolvedValue(undefined),
) => {
  render(<LoginForm onLogin={onLogin} />);
  return {
    onLogin,
    id: screen.getByLabelText('Email or mobile number'),
    pw: screen.getByLabelText('Password'),
    submit: screen.getByRole('button', { name: /sign in/i }),
  };
};

describe('LoginForm validation', () => {
  it('shows required errors and does not submit empty fields', async () => {
    const { onLogin, submit } = setup();
    await userEvent.click(submit);
    expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('rejects an identifier that is neither email nor a valid mobile', async () => {
    const { onLogin, id, pw, submit } = setup();
    await userEvent.type(id, '12345');
    await userEvent.type(pw, 'secret123');
    await userEvent.click(submit);
    expect(
      await screen.findByText('Enter a valid email or 10-digit mobile number.'),
    ).toBeInTheDocument();
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('submits once, normalised, even when clicked twice (double-submit protection)', async () => {
    let release!: () => void;
    const onLogin = vi.fn(() => new Promise<void>((r) => (release = r)));
    const { id, pw, submit } = setup(onLogin);
    await userEvent.type(id, '98765 43210');
    await userEvent.type(pw, 'secret123');
    await userEvent.click(submit);
    await userEvent.click(submit);
    await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
    expect(onLogin).toHaveBeenCalledWith({ identifier: '+919876543210', password: 'secret123' });
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: /sign in/i })).toBeEnabled());
  });

  it('shows the localised server error for bad credentials', async () => {
    const onLogin = vi
      .fn()
      .mockRejectedValue(new AppError({ status: 401, code: 'INVALID_CREDENTIALS' }));
    const { id, pw, submit } = setup(onLogin);
    await userEvent.type(id, 'ops@atol.in');
    await userEvent.type(pw, 'wrong');
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'User ID or password is not correct.',
    );
  });

  it('maps 422 field errors onto the field', async () => {
    const onLogin = vi.fn().mockRejectedValue(
      new AppError({
        status: 422,
        code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'identifier', code: 'INVALID_FORMAT', message: 'x' }],
      }),
    );
    const { id, pw, submit } = setup(onLogin);
    await userEvent.type(id, 'ops@atol.in');
    await userEvent.type(pw, 'whatever1');
    await userEvent.click(submit);
    expect(await screen.findByText('This value is not in the right format.')).toBeInTheDocument();
  });
});

describe('identifier helpers', () => {
  it('accepts email and Indian mobile only', () => {
    expect(isLoginIdentifier('ops@atol.in')).toBe(true);
    expect(isLoginIdentifier('9876543210')).toBe(true);
    expect(isLoginIdentifier('+91 98765 43210')).toBe(true);
    expect(isLoginIdentifier('1234567890')).toBe(false);
    expect(isLoginIdentifier('abc')).toBe(false);
    expect(normaliseIdentifier(' Ops@Atol.in ')).toBe('ops@atol.in');
  });
});
