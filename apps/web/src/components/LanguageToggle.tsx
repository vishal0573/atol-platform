import { Segmented } from 'antd';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, type Language } from '@atol/shared';
import { currentLanguage, setLanguage } from '@/i18n';

export interface LanguageToggleProps {
  size?: 'small' | 'middle' | 'large';
  onChange?: (lang: Language) => void;
}

/** EN | हिन्दी toggle. Switches in place (no reload) and persists to localStorage. */
export function LanguageToggle({ size = 'middle', onChange }: LanguageToggleProps) {
  const { t, i18n } = useTranslation();
  const value: Language = i18n.language === 'hi' ? 'hi' : currentLanguage();
  return (
    <Segmented<Language>
      size={size}
      aria-label={t('common.language.switch_aria')}
      value={value}
      options={LANGUAGES.map((l) => ({ value: l, label: t(`common.language.${l}`) }))}
      onChange={(lang) => {
        void setLanguage(lang);
        onChange?.(lang);
      }}
    />
  );
}
