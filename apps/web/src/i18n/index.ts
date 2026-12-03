import dayjs from 'dayjs';
import 'dayjs/locale/hi';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, type Language } from '@atol/shared';

// Every locales/<lang>/<file>.json holds a top-level segment (common, auth, err, val, status ...);
// all files of a language are merged into one resource so keys match docs/design/04 exactly
// (`val.required`, `status.enquiry.draft`, `err.validation_failed`).
const modules = import.meta.glob<Record<string, unknown>>('../locales/*/*.json', {
  eager: true,
  import: 'default',
});

type Lang = Language;
export const SUPPORTED_LANGUAGES = LANGUAGES;
export const LANGUAGE_STORAGE_KEY = 'atol.language';

function buildResources(): Record<Lang, { translation: Record<string, unknown> }> {
  const out: Record<Lang, { translation: Record<string, unknown> }> = {
    en: { translation: {} },
    hi: { translation: {} },
  };
  for (const [path, json] of Object.entries(modules)) {
    const lang = path.split('/')[2] as Lang;
    if (lang in out) Object.assign(out[lang].translation, json);
  }
  return out;
}

export function readStoredLanguage(): Lang {
  try {
    const v = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (v === 'hi' || v === 'en') return v;
  } catch {
    /* storage unavailable */
  }
  return 'en'; // staff default is English (design 04 rule 11)
}

export function applyLanguage(lang: Lang): void {
  document.documentElement.lang = lang;
  document.documentElement.dataset.lang = lang;
  dayjs.locale(lang);
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: buildResources(),
    lng: readStoredLanguage(),
    fallbackLng: 'en',
    defaultNS: 'translation',
    interpolation: { escapeValue: false }, // React escapes
    returnNull: false,
    initImmediate: false,
  });
  applyLanguage(readStoredLanguage());
}

/** Change language without reloading; persists to localStorage. */
export async function setLanguage(lang: Lang): Promise<void> {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  await i18n.changeLanguage(lang);
  applyLanguage(lang);
}

export function currentLanguage(): Lang {
  return i18n.language === 'hi' ? 'hi' : 'en';
}

export default i18n;
