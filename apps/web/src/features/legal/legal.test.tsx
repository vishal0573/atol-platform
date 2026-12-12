import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { setLanguage } from '@/i18n';
import AccountDeletionInfoPage from './AccountDeletionInfoPage';
import PrivacyPage from './PrivacyPage';

describe('public legal pages', () => {
  it('privacy policy renders in English and Hindi without a session', async () => {
    await setLanguage('en');
    const { unmount } = render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Privacy policy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /atol\.co\.in\/contact/ })).toBeInTheDocument();
    unmount();
    await setLanguage('hi');
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'गोपनीयता नीति' })).toBeInTheDocument();
    await setLanguage('en');
  });

  it('account deletion page explains the in-app path and the 30-day timeline', async () => {
    await setLanguage('en');
    render(
      <MemoryRouter>
        <AccountDeletionInfoPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Profile, then Delete account/)).toBeInTheDocument();
    expect(screen.getByText(/within 30 days/)).toBeInTheDocument();
  });
});
