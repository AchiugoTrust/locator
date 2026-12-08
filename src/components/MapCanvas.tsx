import { useEffect, useRef } from 'react';
import { Circle, CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { LatLngBoundsExpression, LatLngTuple } from 'leaflet';
import type { Point } from '../types';

function MapController({
  points,
  fitToken,
  placing,
  onPlace,
}: {
  points: LatLngTuple[];
  fitToken: string;
  placing: boolean;
  onPlace?: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  const pointsRef = useRef(points);
  pointsRef.current = points;

  useEffect(() => {
    const kick = () => map.invalidateSize();
    const timer = window.setTimeout(kick, 80);
    window.addEventListener('resize', kick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', kick);
    };
  }, [map]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
      const next = pointsRef.current;
      if (next.length === 1) map.setView(next[0], 16);
      else if (next.length > 1) map.fitBounds(next as LatLngBoundsExpression, { padding: [48, 48], maxZoom: 17 });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [map, fitToken]);

  useMapEvents({
    click(event) {
      if (placing && onPlace) onPlace(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

export function MapCanvas({
  captain,
  captainLabel,
  captainAccuracy,
  seeker,
  route,
  dashed,
  placing,
  onPlace,
  fitToken,
}: {
  captain: Point | null;
  captainLabel: string;
  captainAccuracy?: number | null;
  seeker: Point | null;
  route: [number, number][] | null;
  dashed?: boolean;
  placing?: boolean;
  onPlace?: (lat: number, lng: number) => void;
  fitToken: string;
}) {
  const points: LatLngTuple[] = route && route.length > 1
    ? route
    : [
        ...(captain ? [[captain.lat, captain.lng] as LatLngTuple] : []),
        ...(seeker ? [[seeker.lat, seeker.lng] as LatLngTuple] : []),
      ];
  const center: LatLngTuple = points[0] ?? [20, 0];

  return (
    <MapContainer
      center={center}
      zoom={points.length ? 15 : 2}
      minZoom={2}
      maxZoom={19}
      className={placing ? 'placing' : undefined}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapController points={points} fitToken={fitToken} placing={Boolean(placing)} onPlace={onPlace} />
      {route && route.length > 1 && (
        <Polyline
          positions={route}
          pathOptions={{
            color: '#0f6e6a',
            weight: 5,
            opacity: 0.92,
            dashArray: dashed ? '8 10' : undefined,
          }}
        />
      )}
      {captain && captainAccuracy && captainAccuracy > 0 && captainAccuracy < 1500 && (
        <Circle
          center={[captain.lat, captain.lng]}
          radius={captainAccuracy}
          pathOptions={{ color: '#d9772c', weight: 1, fillColor: '#d9772c', fillOpacity: 0.12 }}
        />
      )}
      {captain && (
        <CircleMarker
          center={[captain.lat, captain.lng]}
          radius={10}
          pathOptions={{ color: '#8a4b12', weight: 2, fillColor: '#d9772c', fillOpacity: 1 }}
        >
          <Tooltip permanent direction="top" offset={[0, -8]} className="pin-label">
            {captainLabel}
          </Tooltip>
        </CircleMarker>
      )}
      {seeker && (
        <CircleMarker
          center={[seeker.lat, seeker.lng]}
          radius={8}
          pathOptions={{ color: '#0c3f3d', weight: 2, fillColor: '#1aa39a', fillOpacity: 1 }}
        >
          <Tooltip permanent direction="top" offset={[0, -8]} className="pin-label">
            You
          </Tooltip>
        </CircleMarker>
      )}
    </MapContainer>
  );
}
