import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { useAuthStore } from '@/stores/authStore';
import { isPolicyPassword } from './schemas';

const request = vi.fn();
const reset = vi.fn();
vi.mock('@/api/auth', () => ({
  requestPasswordReset: (...a: unknown[]) => request(...a),
  resetPassword: (...a: unknown[]) => reset(...a),
}));

import ForgotPasswordPage from './ForgotPasswordPage';

const challenge = { challengeId: 'c1', resendAfterSec: 30, expiresInSec: 300 };

function setup() {
  const router = createMemoryRouter(
    [{ path: '/forgot-password', element: <ForgotPasswordPage /> }],
    { initialEntries: ['/forgot-password'] },
  );
  render(
    <AntdApp>
      <RouterProvider router={router} />
    </AntdApp>,
  );
}

async function toStep2() {
  await userEvent.type(screen.getByLabelText('Email or mobile number'), 'Ops@Atol.in');
  await userEvent.click(screen.getByRole('button', { name: /Send OTP$/ }));
  await screen.findByLabelText('OTP');
}

beforeEach(() => {
  request.mockReset().mockResolvedValue(challenge);
  reset.mockReset().mockResolvedValue(undefined);
  useAuthStore.getState().clear();
});

describe('password policy', () => {
  it('matches the server policy', () => {
    expect(isPolicyPassword('Brand-New-Pass-77')).toBe(true);
    expect(isPolicyPassword('short1A')).toBe(false);
    expect(isPolicyPassword('alllowercase123')).toBe(false);
    expect(isPolicyPassword('NOLOWERCASE123')).toBe(false);
    expect(isPolicyPassword('NoDigitsHereAtAll')).toBe(false);
  });
});

describe('forgot password screen', () => {
  it('validates the identifier and does not call the API when empty or invalid', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: /Send OTP$/ }));
    expect(await screen.findByText('This field is required.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Email or mobile number'), '12345');
    await userEvent.click(screen.getByRole('button', { name: /Send OTP$/ }));
    expect(
      await screen.findByText('Enter a valid email or 10-digit mobile number.'),
    ).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it('goes to step 2 with the normalised identifier and a resend countdown', async () => {
    setup();
    await toStep2();
    expect(request).toHaveBeenCalledWith('ops@atol.in');
    expect(screen.getByRole('button', { name: /Send OTP again in \d+ s/ })).toBeDisabled();
  });

  it('shows required, policy and mismatch errors without calling the API', async () => {
    setup();
    await toStep2();
    await userEvent.click(screen.getByRole('button', { name: /Change password$/ }));
    expect((await screen.findAllByText('This field is required.')).length).toBe(3);
    await userEvent.type(screen.getByLabelText('OTP'), '123456');
    await userEvent.type(screen.getByLabelText('New password'), 'weak');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'other');
    await userEvent.click(screen.getByRole('button', { name: /Change password$/ }));
    expect(await screen.findByText(/Use 10 or more characters/)).toBeInTheDocument();
    expect(await screen.findByText('The two passwords do not match.')).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
  });

  it('resets once (double-submit safe) and offers sign in', async () => {
    let release!: () => void;
    reset.mockImplementation(() => new Promise<void>((r) => (release = r)));
    setup();
    await toStep2();
    await userEvent.type(screen.getByLabelText('OTP'), '123456');
    await userEvent.type(screen.getByLabelText('New password'), 'Brand-New-Pass-77');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'Brand-New-Pass-77');
    const submit = screen.getByRole('button', { name: /Change password$/ });
    await userEvent.click(submit);
    await userEvent.click(submit);
    await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
    expect(reset).toHaveBeenCalledWith({
      identifier: 'ops@atol.in',
      code: '123456',
      newPassword: 'Brand-New-Pass-77',
    });
    release();
    expect(await screen.findByText('Password changed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Go to sign in/ })).toBeEnabled();
  });

  it('shows the localised server error for a wrong OTP and stays on step 2', async () => {
    reset.mockRejectedValue(new AppError({ status: 401, code: 'OTP_INVALID' }));
    setup();
    await toStep2();
    await userEvent.type(screen.getByLabelText('OTP'), '111111');
    await userEvent.type(screen.getByLabelText('New password'), 'Brand-New-Pass-77');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'Brand-New-Pass-77');
    await userEvent.click(screen.getByRole('button', { name: /Change password$/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This OTP is not correct');
    expect(screen.getByLabelText('OTP')).toBeInTheDocument();
  });

  it('shows the throttled error when the first request is refused', async () => {
    request.mockRejectedValue(new AppError({ status: 429, code: 'OTP_THROTTLED' }));
    setup();
    await userEvent.type(screen.getByLabelText('Email or mobile number'), 'ops@atol.in');
    await userEvent.click(screen.getByRole('button', { name: /Send OTP$/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many OTP requests');
  });

  it('can go back to change the identifier', async () => {
    setup();
    await toStep2();
    await userEvent.click(screen.getByRole('button', { name: /Use a different email/ }));
    expect(await screen.findByRole('button', { name: /Send OTP$/ })).toBeInTheDocument();
  });
});
