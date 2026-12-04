/// <reference types="google.maps" />
/** Pin and cluster icons for the map. Colours are from docs/design/03-design-system.md (lime accent for vendors, primary blue for requirements). */

import { brand, neutral } from '@/theme';

export type PinKind = 'vendor' | 'requirement';

const STYLE: Record<PinKind, { fill: string; stroke: string; text: string }> = {
  // secondary.500 with ink text (8.1:1); dark-lime outline for the graphic edge on light map tiles
  vendor: { fill: brand.lime, stroke: brand.limeText, text: brand.ink },
  // primary.600 with white text (4.8:1)
  requirement: { fill: brand.blueAction, stroke: neutral.white, text: neutral.white },
};

export const MARKER_COLORS = STYLE;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Vendors are rounded squares and requirements are circles, so the two never rely on colour alone;
 * the text (V / O / D, or a short label plus the count on clusters) says the rest.
 */
export function iconSvg(kind: PinKind, label: string, w: number, h = w): string {
  const s = STYLE[kind];
  const shape =
    kind === 'vendor'
      ? `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="6" fill="${s.fill}" stroke="${s.stroke}" stroke-width="2"/>`
      : `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 2}" ry="${h / 2 - 2}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="2"/>`;
  const size = w > 34 ? 14 : 13;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    shape +
    `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="Noto Sans, Noto Sans Devanagari, Nirmala UI, Mangal, Arial, sans-serif" font-size="${size}" font-weight="700" fill="${s.text}">${esc(label)}</text></svg>`
  );
}

export function svgUrl(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/** Icon for google.maps.Marker. Call only after the Maps API has loaded (it builds google.maps.Size / Point). */
export function markerIcon(kind: PinKind, label: string, w: number, h = w): google.maps.Icon {
  return {
    url: svgUrl(iconSvg(kind, label, w, h)),
    scaledSize: new google.maps.Size(w, h),
    anchor: new google.maps.Point(w / 2, h / 2),
  };
}

/** Cluster icon: wider for more digits, e.g. "V 12" or "R 1204". */
export function clusterIcon(kind: PinKind, short: string, count: number): google.maps.Icon {
  const text = `${short} ${count}`;
  const w = Math.max(46, 24 + text.length * 10);
  return markerIcon(kind, text, w, 40);
}
