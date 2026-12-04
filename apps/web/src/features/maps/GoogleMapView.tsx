/// <reference types="google.maps" />
import { MarkerClusterer, type Renderer } from '@googlemaps/markerclusterer';
import { APIProvider, InfoWindow, Map, Marker, useMap } from '@vis.gl/react-google-maps';
import { Flex, Typography } from 'antd';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { MapPoints } from './api';
import { entityPath } from './api';
import { clusterIcon, markerIcon, MARKER_COLORS, type PinKind } from './markerIcons';

type Sel = { lat: number; lng: number; title: string; sub: string; path: string };
type Pin = {
  key: string;
  position: google.maps.LatLngLiteral;
  title: string;
  icon: google.maps.Icon;
  sel: Sel;
};
type Register = (key: string, marker: google.maps.Marker | null) => void;

/** One React-managed classic marker; hands its google.maps.Marker to the clusterer through `register`. */
const PinMarker = memo(function PinMarker({
  pin,
  register,
  onSelect,
}: {
  pin: Pin;
  register: Register;
  onSelect: (s: Sel) => void;
}) {
  const ref = useCallback(
    (m: google.maps.Marker | null) => register(pin.key, m),
    [register, pin.key],
  );
  return (
    <Marker
      ref={ref}
      position={pin.position}
      title={pin.title}
      icon={pin.icon}
      onClick={() => onSelect(pin.sel)}
    />
  );
});

/**
 * Groups the pins of one kind with @googlemaps/markerclusterer. Vendors and requirements get their own clusterer, so a
 * cluster never mixes them and each cluster says which kind it holds (shape, letter and count).
 */
function PinGroup({
  kind,
  pins,
  renderer,
  onSelect,
}: {
  kind: PinKind;
  pins: Pin[];
  renderer: Renderer;
  onSelect: (s: Sel) => void;
}) {
  const map = useMap();
  const clusterer = useRef<MarkerClusterer | null>(null);
  const markers = useRef(new globalThis.Map<string, google.maps.Marker>());
  const [version, setVersion] = useState(0);

  // Markers register from ref callbacks during one commit; the version bump batches them into a single re-cluster.
  const register = useCallback<Register>((key, marker) => {
    if (marker) markers.current.set(key, marker);
    else markers.current.delete(key);
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!map) return;
    const c = new MarkerClusterer({ map, renderer });
    clusterer.current = c;
    return () => {
      c.clearMarkers();
      c.setMap(null);
      clusterer.current = null;
    };
  }, [map, renderer]);

  useEffect(() => {
    const c = clusterer.current;
    if (!c) return;
    c.clearMarkers(true);
    c.addMarkers(Array.from(markers.current.values()));
  }, [version, renderer, map]);

  return (
    <div data-pin-group={kind}>
      {pins.map((p) => (
        <PinMarker key={p.key} pin={p} register={register} onSelect={onSelect} />
      ))}
    </div>
  );
}

/** Builds the pins and the cluster renderers. Rendered inside <Map>, so the Maps API is loaded here. */
function Pins({ points, onSelect }: { points: MapPoints; onSelect: (s: Sel) => void }) {
  const { t } = useTranslation();
  const vShort = t('maps.legend.vendor_short');
  const rShort = t('maps.legend.req_short');

  const vendorPins = useMemo<Pin[]>(
    () =>
      points.vendors.map((v) => ({
        key: `v-${v.id}`,
        position: { lat: v.lat, lng: v.lng },
        title: v.firm,
        icon: markerIcon('vendor', vShort, 30),
        sel: {
          lat: v.lat,
          lng: v.lng,
          title: v.firm,
          sub: `${t(`maps.vendor_type.${v.type}`)}${v.location ? ` · ${v.location}` : ''}`,
          path: entityPath('VENDOR', v.id),
        },
      })),
    [points.vendors, t, vShort],
  );

  const reqPins = useMemo<Pin[]>(
    () =>
      points.requirements.flatMap((r) =>
        (['origin', 'destination'] as const).map((end) => {
          const place = r[end];
          return {
            key: `${end === 'origin' ? 'o' : 'd'}-${r.kind}-${r.id}`,
            position: { lat: place.lat, lng: place.lng },
            title: `${r.number}: ${place.name}`,
            icon: markerIcon(
              'requirement',
              t(end === 'origin' ? 'maps.legend.origin_short' : 'maps.legend.dest_short'),
              28,
            ),
            sel: {
              lat: place.lat,
              lng: place.lng,
              title: r.number,
              sub: `${r.origin.name} - ${r.destination.name}`,
              path: entityPath(r.kind, r.id),
            },
          };
        }),
      ),
    [points.requirements, t],
  );

  const clusterRenderer = useCallback(
    (
      kind: PinKind,
      short: string,
      titleKey: 'maps.cluster.vendor' | 'maps.cluster.req',
    ): Renderer => ({
      render: ({ count, position }) =>
        new google.maps.Marker({
          position,
          icon: clusterIcon(kind, short, count),
          title: t(titleKey, { count }),
          // above single pins; the few vendors stay on top of the many requirement pins
          zIndex: Number(google.maps.Marker.MAX_ZINDEX) + (kind === 'vendor' ? 10000 : 0) + count,
        }),
    }),
    [t],
  );
  const vendorRenderer = useMemo(
    () => clusterRenderer('vendor', vShort, 'maps.cluster.vendor'),
    [clusterRenderer, vShort],
  );
  const reqRenderer = useMemo(
    () => clusterRenderer('requirement', rShort, 'maps.cluster.req'),
    [clusterRenderer, rShort],
  );

  return (
    <>
      <PinGroup kind="vendor" pins={vendorPins} renderer={vendorRenderer} onSelect={onSelect} />
      <PinGroup kind="requirement" pins={reqPins} renderer={reqRenderer} onSelect={onSelect} />
    </>
  );
}

function Swatch({ kind }: { kind: PinKind }) {
  const c = MARKER_COLORS[kind];
  return (
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        width: 14,
        height: 14,
        marginRight: 6,
        verticalAlign: 'middle',
        background: c.fill,
        border: `2px solid ${kind === 'vendor' ? c.stroke : MARKER_COLORS.requirement.fill}`,
        borderRadius: kind === 'vendor' ? 4 : '50%',
      }}
    />
  );
}

/** The Google map itself. Loaded lazily and only when a browser key exists, so no Google script is fetched otherwise. */
export default function GoogleMapView({ apiKey, points }: { apiKey: string; points: MapPoints }) {
  const { t } = useTranslation();
  const [sel, setSel] = useState<Sel | null>(null);
  // a window opened for a pin that a filter or refetch has removed must close
  useEffect(() => setSel(null), [points]);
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
          <Pins points={points} onSelect={setSel} />
          {sel && (
            <InfoWindow
              position={{ lat: sel.lat, lng: sel.lng }}
              pixelOffset={[0, -16]}
              onCloseClick={() => setSel(null)}
            >
              <div>
                <strong>{sel.title}</strong>
                <div>{sel.sub}</div>
                <Link to={sel.path}>{t('maps.open')}</Link>
              </div>
            </InfoWindow>
          )}
        </Map>
      </div>
      <Flex gap={16} wrap style={{ marginTop: 8 }} data-testid="maps-legend">
        <Typography.Text>
          <Swatch kind="vendor" />
          {t('maps.legend.vendor_item')}
        </Typography.Text>
        <Typography.Text>
          <Swatch kind="requirement" />
          {t('maps.legend.req_item')}
        </Typography.Text>
        <Typography.Text type="secondary">{t('maps.legend.hint')}</Typography.Text>
      </Flex>
    </APIProvider>
  );
}
