import { APIProvider, InfoWindow, Map, Marker } from '@vis.gl/react-google-maps';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { MapPoints } from './api';
import { entityPath } from './api';

type Sel = { lat: number; lng: number; title: string; sub: string; path: string };

/** The Google map itself. Loaded lazily and only when a browser key exists, so no Google script is fetched otherwise. */
export default function GoogleMapView({ apiKey, points }: { apiKey: string; points: MapPoints }) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<Sel | null>(null);
  return (
    <APIProvider apiKey={apiKey} language={document.documentElement.lang || 'en'} region="IN">
      <div style={{ height: 420, width: '100%' }} role="region" aria-label={t('maps.map_aria')}>
        <Map
          defaultCenter={{ lat: 22.8, lng: 79 }}
          defaultZoom={5}
          gestureHandling="cooperative"
          streetViewControl={false}
          mapTypeControl={false}
        >
          {points.vendors.map((v) => (
            <Marker
              key={`v-${v.id}`}
              position={{ lat: v.lat, lng: v.lng }}
              title={v.firm}
              onClick={() =>
                setSel({
                  lat: v.lat,
                  lng: v.lng,
                  title: v.firm,
                  sub: `${t(`maps.vendor_type.${v.type}`)}${v.location ? ` · ${v.location}` : ''}`,
                  path: entityPath('VENDOR', v.id),
                })
              }
            />
          ))}
          {points.requirements.flatMap((r) => [
            <Marker
              key={`o-${r.kind}-${r.id}`}
              position={{ lat: r.origin.lat, lng: r.origin.lng }}
              label="O"
              title={`${r.number}: ${r.origin.name}`}
              onClick={() =>
                setSel({
                  lat: r.origin.lat,
                  lng: r.origin.lng,
                  title: r.number,
                  sub: `${r.origin.name} - ${r.destination.name}`,
                  path: entityPath(r.kind, r.id),
                })
              }
            />,
            <Marker
              key={`d-${r.kind}-${r.id}`}
              position={{ lat: r.destination.lat, lng: r.destination.lng }}
              label="D"
              title={`${r.number}: ${r.destination.name}`}
              onClick={() =>
                setSel({
                  lat: r.destination.lat,
                  lng: r.destination.lng,
                  title: r.number,
                  sub: `${r.origin.name} - ${r.destination.name}`,
                  path: entityPath(r.kind, r.id),
                })
              }
            />,
          ])}
          {sel && (
            <InfoWindow position={{ lat: sel.lat, lng: sel.lng }} onCloseClick={() => setSel(null)}>
              <div>
                <strong>{sel.title}</strong>
                <div>{sel.sub}</div>
                <Link to={sel.path}>{t('maps.open')}</Link>
              </div>
            </InfoWindow>
          )}
        </Map>
      </div>
    </APIProvider>
  );
}
