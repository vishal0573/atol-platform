import { Client } from '@googlemaps/google-maps-services-js';

export const MAPS_CLIENT = Symbol('MAPS_CLIENT');

export interface MapsPoint {
  lat?: number | null;
  lng?: number | null;
  /** Text fallback ("Pune, Maharashtra") when there are no coordinates */
  label: string;
}

/** Port to the distance provider so tests use a fake and no key is ever needed outside production. */
export interface MapsClient {
  /** Road distance in km (driving). Throws on a provider error. */
  distanceKm(from: MapsPoint, to: MapsPoint): Promise<number>;
}

const place = (p: MapsPoint): string | { lat: number; lng: number } =>
  p.lat != null && p.lng != null ? { lat: Number(p.lat), lng: Number(p.lng) } : p.label;

/** Google Distance Matrix through the official client (one origin, one destination = one billed element). */
export class GoogleMapsClient implements MapsClient {
  private readonly client = new Client({});

  constructor(
    private readonly key: string,
    private readonly timeoutMs: number,
  ) {}

  async distanceKm(from: MapsPoint, to: MapsPoint): Promise<number> {
    const res = await this.client.distancematrix({
      params: {
        origins: [place(from)],
        destinations: [place(to)],
        key: this.key,
        mode: 'driving' as never,
        units: 'metric' as never,
      },
      timeout: this.timeoutMs,
    });
    const el = res.data.rows[0]?.elements[0];
    if (!el || el.status !== 'OK') throw new Error(`distance status ${el?.status ?? 'EMPTY'}`);
    return Math.round((el.distance.value / 1000) * 10) / 10;
  }
}
