import type { PermissionCode } from '@atol/shared';

export type ShortcutId =
  | 'help'
  | 'newEnquiry'
  | 'newPlacement'
  | 'save'
  | 'submit'
  | `menu${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

export interface ShortcutDef {
  id: 'help' | 'newEnquiry' | 'newPlacement' | 'save' | 'submit' | 'menu';
  keys: string;
  labelKey: string;
  perm?: PermissionCode;
  /** The browser keeps these for itself; they work in the desktop app only. */
  desktopOnly?: boolean;
}

/** design 01 (keyboard first on Desktop). Ctrl+K, F2 and grid Enter are not built: no global search or grid keys yet. */
export const SHORTCUTS: readonly ShortcutDef[] = [
  {
    id: 'newEnquiry',
    keys: 'Ctrl+N',
    labelKey: 'shell.keys.new_enquiry',
    perm: 'enquiries.create',
    desktopOnly: true,
  },
  {
    id: 'newPlacement',
    keys: 'Ctrl+Shift+N',
    labelKey: 'shell.keys.new_placement',
    perm: 'placements.create',
    desktopOnly: true,
  },
  { id: 'save', keys: 'Ctrl+S', labelKey: 'shell.keys.save' },
  { id: 'submit', keys: 'Ctrl+Enter', labelKey: 'shell.keys.submit' },
  { id: 'menu', keys: 'Alt+1 ... Alt+9', labelKey: 'shell.keys.menu' },
  { id: 'help', keys: '?', labelKey: 'shell.keys.help' },
];

export const isEditable = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

/** Maps a key press to a shortcut id, or null. Pure so it can be tested without the DOM. */
export function matchShortcut(
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target'>,
): ShortcutId | null {
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (ctrl && !e.altKey) {
    if (k === 'n') return e.shiftKey ? 'newPlacement' : 'newEnquiry';
    if (k === 's' && !e.shiftKey) return 'save';
    if (k === 'enter') return 'submit';
    return null;
  }
  if (e.altKey && !ctrl && !e.shiftKey && /^[1-9]$/.test(e.key))
    return `menu${e.key}` as ShortcutId;
  if (!ctrl && !e.altKey && e.key === '?' && !isEditable(e.target)) return 'help';
  return null;
}

/** The form the user is working in: the focused one, else the topmost dialog or drawer, else the page form. */
export function activeForm(doc: Document = document): HTMLFormElement | null {
  const focused = doc.activeElement?.closest('form');
  if (focused) return focused;
  const layers = doc.querySelectorAll<HTMLElement>('.ant-modal-wrap, .ant-drawer-open');
  for (let i = layers.length - 1; i >= 0; i--) {
    const f = layers[i]?.querySelector('form');
    if (f) return f;
  }
  const forms = doc.querySelectorAll<HTMLFormElement>('main form');
  return forms.length === 1 ? (forms[0] ?? null) : null;
}
