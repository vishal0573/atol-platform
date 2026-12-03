// Chart colours (design system 03 s7.1, validated with the dataviz skill's validate_palette.js).
// Fixed-meaning colours (vehicle source, zone) always keep their own hue; everything else follows the
// categorical order and is never recoloured by rank or filter.
import { brand, neutral, statusColours, vehicleSourceColours, zoneColours } from './tokens';

/** Categorical slots 1-8 of design 03 s7.1 (use at most 5 per chart; the rest folds into slate "Other"). */
export const categorical = [
  '#008CD1',
  '#7A9A1E',
  '#E39B2D',
  '#5B4BC4',
  '#0B7F8C',
  '#C94F8A',
  '#8C5A3C',
  '#5B6B7F',
] as const;

/** Single-series bars and lines: slot 1 (ATOL blue, 3.7:1 on white, a graphic not text). */
export const seriesBlue = brand.blue;
/** Secondary series next to a blue one: the 200-step tint of the same hue (design 03 s7.1). */
export const seriesBlueTint = '#9EDCFA';
/** Sequential single-hue ramp for heatmaps, light (little) to dark (a lot), 5 steps (design 03 s7.1). */
export const sequentialBlue = ['#E7F6FE', '#9EDCFA', '#34B5F4', '#0078B4', '#004D73'] as const;
/** Loss branch of a funnel and the "Other" bucket: slate. */
export const seriesSlate = categorical[7];

/**
 * Vehicle sources in the order they are stacked. The design hexes are fixed; the ORDER keeps the amber / lime pair
 * (protan DeltaE 5.1) from touching: validate_palette.js on this order passes lightness, CVD (min 9.2) and the
 * normal-vision floor. Two advisories remain and are covered by direct labels, the legend icon, the table view and a 2px
 * gap: teal #0B7F8C is slightly under the chroma floor (0.092 vs 0.10) and amber is 2.3:1 on white.
 */
export const SOURCE_ORDER = ['OWN_FLEET', 'OWNER', 'BROKER_OWNER', 'BROKER', 'UNKNOWN'] as const;
export type SourceKey = (typeof SOURCE_ORDER)[number];

export const sourceColour: Record<SourceKey, string> = {
  OWN_FLEET: vehicleSourceColours.own_fleet.solid,
  OWNER: vehicleSourceColours.lorry_owner.solid,
  BROKER_OWNER: vehicleSourceColours.broker_owner.solid,
  BROKER: vehicleSourceColours.broker.solid,
  UNKNOWN: neutral.grey400,
};

/** Message channels in the cost chart (WhatsApp blue, SMS indigo, email amber, anything else magenta). */
export const channelColour: Record<string, string> = {
  WHATSAPP: categorical[0],
  SMS: categorical[3],
  EMAIL: categorical[2],
  OTHER: categorical[5],
};

export const zoneKey = (name: string | null | undefined): keyof typeof zoneColours | null => {
  const n = (name ?? '').toLowerCase();
  return (
    (Object.keys(zoneColours) as (keyof typeof zoneColours)[]).find((k) => n.includes(k)) ?? null
  );
};

/** Text inks for chart labels (labels never wear the series colour). */
export const chartInk = {
  primary: neutral.grey900,
  secondary: neutral.grey600,
  grid: neutral.grey100,
  axis: neutral.grey300,
  surface: neutral.white,
  target: neutral.ink,
  good: statusColours.green.solid,
  bad: statusColours.red.solid,
} as const;
