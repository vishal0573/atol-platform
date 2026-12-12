// Single source of colour/spacing tokens for the web portal and desktop (docs/design/03-design-system.md).
// Feature code must NOT contain hex/rgb colours (ESLint `no-restricted-syntax`); import from here,
// use `theme.useToken()`, or the CSS variables emitted by `cssVariables()`.

export const brand = {
  blue: '#008CD1', // graphics, large text, focus ring
  blueAction: '#0078B4', // buttons, links (AA with white text)
  lime: '#B5CC3A', // accent fill, dark text only
  limeDark: '#7A9A1E', // lime icons on white
  limeText: '#65721E', // lime-coloured text on white (AA)
  ink: '#292927',
  navy: '#245484',
  navySidebar: '#1A3F66',
  navyDeep: '#0F2742',
} as const;

export const neutral = {
  white: '#FFFFFF',
  grey900: '#1C2733',
  ink: '#292927',
  grey700: '#3F4E5F',
  grey600: '#5B6B7F',
  grey400: '#A9B4C1',
  grey300: '#D5DCE4',
  grey100: '#EEF2F6',
  grey50: '#F6F8FA',
} as const;

export const primaryScale = {
  50: '#E7F6FE',
  100: '#CAECFC',
  200: '#9EDCFA',
  300: '#69C8F7',
  400: '#34B5F4',
  500: '#008CD1',
  600: '#0078B4',
  700: '#006292',
  800: '#004D73',
  900: '#003854',
} as const;

export type StatusColour =
  'blue' | 'green' | 'amber' | 'red' | 'grey' | 'indigo' | 'teal' | 'yellow' | 'orange' | 'darkred';

export interface StatusColourSet {
  /** icon, border, dot */
  solid: string;
  /** badge background */
  tint: string;
  /** label text on tint */
  text: string;
  /** label colour on a solid fill */
  onSolid: string;
}

// Design system 2.1.
export const statusColours: Record<StatusColour, StatusColourSet> = {
  blue: { solid: '#0078B4', tint: '#E1F1FA', text: '#004D73', onSolid: '#FFFFFF' },
  green: { solid: '#1A7F46', tint: '#DDF2E5', text: '#14633A', onSolid: '#FFFFFF' },
  amber: { solid: '#E39B2D', tint: '#FFF1D6', text: '#7A4A00', onSolid: '#292927' },
  red: { solid: '#C62F2F', tint: '#FBE4E4', text: '#8E1F1F', onSolid: '#FFFFFF' },
  grey: { solid: '#5B6B7F', tint: '#EEF2F6', text: '#3F4E5F', onSolid: '#FFFFFF' },
  indigo: { solid: '#5B4BC4', tint: '#ECE9FB', text: '#3D2F9A', onSolid: '#FFFFFF' },
  teal: { solid: '#0B7F8C', tint: '#DDF2F4', text: '#075A64', onSolid: '#FFFFFF' },
  yellow: { solid: '#F2C200', tint: '#FFF7CC', text: '#6B5400', onSolid: '#292927' },
  orange: { solid: '#E8730C', tint: '#FFE9D6', text: '#8A3F00', onSolid: '#292927' },
  darkred: { solid: '#7F1D1D', tint: '#F3D9D9', text: '#7F1D1D', onSolid: '#FFFFFF' },
};

export type EscalationLevel = 0 | 1 | 2 | 3 | 4;

/** Escalation levels L0-L4: colour, border weight (px) and solid fill for L4 (design 2.1 rule 3). */
export const escalationLevels: Record<
  EscalationLevel,
  { colour: StatusColour; borderWidth: number; solidFill: boolean }
> = {
  0: { colour: 'grey', borderWidth: 1, solidFill: false },
  1: { colour: 'yellow', borderWidth: 1, solidFill: false },
  2: { colour: 'orange', borderWidth: 1.5, solidFill: false },
  3: { colour: 'red', borderWidth: 2, solidFill: false },
  4: { colour: 'darkred', borderWidth: 2, solidFill: true },
};

// Vehicle sources (2.3) and zones (2.4).
export const vehicleSourceColours = {
  own_fleet: { solid: '#008CD1', tint: '#E1F1FA', text: '#004D73' },
  lorry_owner: { solid: '#7A9A1E', tint: '#F1F6DA', text: '#4A5316' },
  broker: { solid: '#E39B2D', tint: '#FFF1D6', text: '#7A4A00' },
  broker_owner: { solid: '#0B7F8C', tint: '#DDF2F4', text: '#075A64' },
} as const;

export const zoneColours = {
  north: { solid: '#3B5BDB', tint: '#E5EBFC' },
  east: { solid: '#E8730C', tint: '#FFE9D6' },
  south: { solid: '#2E9E6B', tint: '#DDF3E8' },
  west: { solid: '#A855A8', tint: '#F5E3F5' },
} as const;

export const fontFamily = "'Noto Sans', 'Noto Sans Devanagari', 'Segoe UI', system-ui, sans-serif";

/** Web breakpoints (design 08 s1): xs 360, sm 768, md 1024, lg 1280, xl 1600. */
export const breakpoints = { xs: 360, sm: 768, md: 1024, lg: 1280, xl: 1600 } as const;

export const layout = {
  siderWidth: 256, // D-108: 232 cut "Zones, regions, branches" and longer Hindi labels
  siderCollapsedWidth: 64,
  headerHeight: 56,
} as const;

/** CSS custom properties generated from the status table (design 03 s8: --status-blue-bg etc). */
export function cssVariables(): string {
  const lines: string[] = [];
  for (const [name, c] of Object.entries(statusColours)) {
    lines.push(
      `--status-${name}-bg:${c.tint}`,
      `--status-${name}-solid:${c.solid}`,
      `--status-${name}-fg:${c.text}`,
    );
  }
  lines.push(
    `--atol-brand:${brand.blue}`,
    `--atol-action:${brand.blueAction}`,
    `--atol-lime:${brand.lime}`,
    `--atol-ink:${brand.ink}`,
    `--atol-bg:${neutral.grey50}`,
    `--atol-border:${neutral.grey300}`,
    `--atol-navy:${brand.navy}`,
    `--atol-on-navy:${neutral.white}`,
    `--atol-sider-scroll:rgba(255,255,255,0.28)`,
  );
  return `:root{${lines.join(';')}}`;
}
