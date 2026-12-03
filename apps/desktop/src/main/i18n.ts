import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Language, UpdateStatus } from '../shared';

/** Main-process strings (tray, update status). EN + HI; follows the web app's language via IPC. */
const STRINGS = {
  en: {
    open: 'Open ATOL',
    unread: 'Unread notifications: {{count}}',
    checkUpdates: 'Check for updates',
    quit: 'Quit ATOL',
    tooltip: 'ATOL',
    tooltipUnread: 'ATOL - {{count}} unread',
    badgeAlt: '{{count}} unread notifications',
    dismiss: 'Dismiss',
    'update.checking': 'Checking for updates...',
    'update.not-available': 'ATOL is up to date.',
    'update.available': 'Downloading update {{version}}...',
    'update.downloading': 'Downloading update {{version}} ({{percent}}%)',
    'update.downloaded': 'Update {{version}} ready - restart ATOL to install',
    'update.error': 'Update check failed',
    'update.disabled': 'Updates are off in this build',
    installNow: 'Restart to install update',
  },
  hi: {
    open: 'ATOL खोलें',
    unread: 'अपठित सूचनाएँ: {{count}}',
    checkUpdates: 'अपडेट जाँचें',
    quit: 'ATOL बंद करें',
    tooltip: 'ATOL',
    tooltipUnread: 'ATOL - {{count}} अपठित',
    badgeAlt: '{{count}} अपठित सूचनाएँ',
    dismiss: 'हटाएँ',
    'update.checking': 'अपडेट जाँचे जा रहे हैं...',
    'update.not-available': 'ATOL अद्यतन है।',
    'update.available': 'अपडेट {{version}} डाउनलोड हो रहा है...',
    'update.downloading': 'अपडेट {{version}} डाउनलोड हो रहा है ({{percent}}%)',
    'update.downloaded': 'अपडेट {{version}} तैयार है - इंस्टॉल के लिए ATOL फिर शुरू करें',
    'update.error': 'अपडेट जाँच विफल रही',
    'update.disabled': 'इस संस्करण में अपडेट बंद हैं',
    installNow: 'अपडेट इंस्टॉल करने के लिए फिर शुरू करें',
  },
} as const;

export type StringKey = keyof (typeof STRINGS)['en'];

let language: Language = 'en';

export function tr(
  key: StringKey,
  params: Record<string, string | number> = {},
  lang: Language = language,
): string {
  const template: string = STRINGS[lang][key] ?? STRINGS.en[key];
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? ''));
}

export const getLanguage = (): Language => language;

const prefsFile = (): string => join(app.getPath('userData'), 'prefs.json');

export function loadLanguage(): void {
  try {
    const v = (JSON.parse(readFileSync(prefsFile(), 'utf8')) as { language?: string }).language;
    if (v === 'en' || v === 'hi') language = v;
  } catch {
    /* first run */
  }
}

export function setLanguage(next: Language): void {
  if (next === language) return;
  language = next;
  try {
    writeFileSync(prefsFile(), JSON.stringify({ language }));
  } catch {
    /* non-fatal */
  }
}

export function updateStatusText(s: UpdateStatus): string {
  switch (s.state) {
    case 'idle':
      return tr('checkUpdates');
    case 'checking':
      return tr('update.checking');
    case 'not-available':
      return tr('update.not-available');
    case 'available':
      return tr('update.available', { version: s.version });
    case 'downloading':
      return tr('update.downloading', { version: s.version, percent: Math.round(s.percent) });
    case 'downloaded':
      return tr('update.downloaded', { version: s.version });
    case 'error':
      return tr('update.error');
    case 'disabled':
      return tr('update.disabled');
  }
}
