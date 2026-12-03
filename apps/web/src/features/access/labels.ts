import i18n from '@/i18n';

/** Human label for a permission module; falls back to the code so a new module never shows blank. */
export function moduleLabel(module: string): string {
  const key = `access.module.${module}`;
  return i18n.exists(key) ? i18n.t(key) : module;
}

export function actionLabel(action: string): string {
  const key = `access.action.${action}`;
  return i18n.exists(key) ? i18n.t(key) : action;
}

export function fieldGroupLabel(code: string, fallback: string): string {
  const key = `access.fieldgroup.${code}`;
  return i18n.exists(key) ? i18n.t(key) : fallback;
}

export function fieldGroupHint(code: string): string | undefined {
  const key = `access.fieldgroup_hint.${code}`;
  return i18n.exists(key) ? i18n.t(key) : undefined;
}
