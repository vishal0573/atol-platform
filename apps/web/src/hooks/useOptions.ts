import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { optionListDef, type OptionListKey } from '@atol/shared';

/** One value of an admin-managed option list (GET /lookups/options). */
export interface OptionItem {
  id: string | null;
  code: string;
  name: string;
  nameHi: string | null;
}

export interface SelectOption {
  value: string;
  label: string;
}

export const OPTION_STALE_MS = 5 * 60_000;
export const optionKeys = {
  all: ['options'] as const,
  list: (listKey: string) => ['options', listKey] as const,
};

/** The catalogue as picker rows: shown while the lists load (or when they cannot be loaded), so a form never blanks. */
const fallbackItems = (listKey: string): OptionItem[] =>
  (optionListDef(listKey)?.seeds ?? []).map((s) => ({
    id: null,
    code: s.code,
    name: s.label,
    nameHi: s.labelHi,
  }));

const localName = (item: OptionItem, hindi: boolean): string =>
  hindi ? item.nameHi?.trim() || item.name : item.name;

/** Active values of a list, ordered as the admin arranged them. Falls back to the built-in catalogue. */
export function useOptionItems(listKey: OptionListKey) {
  const q = useQuery({
    queryKey: optionKeys.list(listKey),
    queryFn: async () => {
      const res = await api.get<{ data: OptionItem[] }>('/lookups/options', {
        params: { listKey },
      });
      const rows = res?.data?.data;
      // an empty or malformed answer keeps the built-in values so a form never loses its choices
      if (!Array.isArray(rows) || rows.length === 0) throw new Error('no options returned');
      return rows;
    },
    staleTime: OPTION_STALE_MS,
    meta: { silent: true },
  });
  const items = q.data ?? fallbackItems(listKey);
  return { items, isLoading: q.isLoading, isError: q.isError, isFallback: !q.data };
}

export interface UseOptionsConfig {
  /** `code` (default) or `name`: STATE stores the English name, not the code. */
  value?: 'code' | 'name';
  /** A value the record already holds: kept in the list even when the admin has hidden it since. */
  keep?: string | null;
}

/** AntD select options for a list, labelled in the current language (Hindi falling back to English). */
export function useOptions(listKey: OptionListKey, cfg: UseOptionsConfig = {}): SelectOption[] {
  const { i18n } = useTranslation();
  const hindi = i18n.language.startsWith('hi');
  const { items } = useOptionItems(listKey);
  const by = cfg.value ?? 'code';
  const keep = cfg.keep;
  return useMemo(() => {
    const out = items.map((i) => ({
      value: by === 'name' ? i.name : i.code,
      label: localName(i, hindi),
    }));
    if (keep && !out.some((o) => o.value === keep)) out.push({ value: keep, label: keep });
    return out;
  }, [items, hindi, by, keep]);
}

/** code -> label in the current language; the catalogue label (or the raw code) while loading or for a hidden value. */
export function useOptionLabel(
  listKey: OptionListKey,
): (code: string | null | undefined) => string {
  const { i18n } = useTranslation();
  const hindi = i18n.language.startsWith('hi');
  const { items } = useOptionItems(listKey);
  return useCallback(
    (code) => {
      if (!code) return '';
      const hit =
        items.find((i) => i.code === code) ?? fallbackItems(listKey).find((i) => i.code === code);
      return hit ? localName(hit, hindi) : code;
    },
    [items, hindi, listKey],
  );
}
