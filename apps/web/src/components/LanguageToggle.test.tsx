import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTranslation } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';
import { LANGUAGE_STORAGE_KEY, setLanguage } from '@/i18n';
import { LanguageToggle } from './LanguageToggle';

function Probe() {
  const { t } = useTranslation();
  return <p data-testid="probe">{t('state.offline.banner')}</p>;
}

afterEach(async () => {
  await setLanguage('en');
});

describe('LanguageToggle', () => {
  it('switches to Hindi without a reload and persists the choice', async () => {
    render(
      <>
        <LanguageToggle />
        <Probe />
      </>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('No internet');

    await userEvent.click(screen.getByText('हिन्दी'));

    expect(screen.getByTestId('probe')).toHaveTextContent('इंटरनेट नहीं है');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('hi');
    expect(document.documentElement.lang).toBe('hi');

    await userEvent.click(screen.getByText('EN'));
    expect(screen.getByTestId('probe')).toHaveTextContent('No internet');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  });
});
