import type { Drill } from './api';

/** Register / list URL behind a figure. The drill params are the register's own filter names, so they go in verbatim. */
export function drillHref(d: Drill | undefined): string | undefined {
  if (!d) return undefined;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(d.params ?? {})) qs.set(k, String(v));
  const s = qs.toString();
  if (d.register) return `/reports/registers/${d.register}${s ? `?${s}` : ''}`;
  if (d.path) return `${d.path}${s ? `?${s}` : ''}`;
  return undefined;
}
