import { Grid } from 'antd';

export type Bp = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/**
 * Design 08 s1 names (xs 360, sm 768, md 1024, lg 1280, xl 1600) on top of AntD's useBreakpoint,
 * whose keys are shifted by one (AntD md = our sm, lg = md, xl = lg, xxl = xl).
 */
export function useBp(): Bp {
  const s = Grid.useBreakpoint();
  if (s.xxl) return 'xl';
  if (s.xl) return 'lg';
  if (s.lg) return 'md';
  if (s.md) return 'sm';
  return 'xs';
}
