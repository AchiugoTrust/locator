import type { Point, RouteLine, RouteStep } from './types';

const EARTH_M = 6_371_000;

export function distanceMeters(a: Point, b: Point) {
  const p1 = (a.lat * Math.PI) / 180;
  const p2 = (b.lat * Math.PI) / 180;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng * Math.PI) / 180) - ((a.lng * Math.PI) / 180);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

export function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

export function formatAgo(iso: string) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 15) return 'just now';
  if (seconds < 60) return `${seconds} sec ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} hr ago`;
}

export function formatCoord(lat: number, lng: number) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lng).toFixed(5)}° ${ew}`;
}

export function prettyCode(code: string) {
  if (code.length !== 6) return code;
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function stepText(step: { name?: string; maneuver?: { type?: string; modifier?: string } }) {
  const type = step.maneuver?.type ?? '';
  const modifier = (step.maneuver?.modifier ?? '').replace(/-/g, ' ');
  const name = step.name?.trim();
  if (type === 'arrive') return 'Arrive at the Captain';
  if (type === 'depart') return name ? `Start along ${name}` : 'Start toward the Captain';
  if (type === 'roundabout' || type === 'rotary') {
    return name ? `Take the roundabout onto ${name}` : 'Take the roundabout';
  }
  if (modifier) {
    return name ? `${capitalize(modifier)} onto ${name}` : capitalize(modifier);
  }
  return name ? `Continue on ${name}` : 'Continue';
}

type OsrmResponse = {
  code?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry?: { coordinates?: [number, number][] };
    legs?: {
      steps?: {
        distance?: number;
        name?: string;
        maneuver?: { type?: string; modifier?: string };
      }[];
    }[];
  }[];
};

function straight(from: Point, to: Point): RouteLine {
  return {
    points: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    distance: distanceMeters(from, to),
    duration: null,
    approximate: true,
    steps: [],
  };
}

export async function fetchRoute(from: Point, to: Point, profile: 'foot' | 'driving', signal: AbortSignal): Promise<RouteLine> {
  if (distanceMeters(from, to) < 25) {
    return {
      points: [
        [from.lat, from.lng],
        [to.lat, to.lng],
      ],
      distance: distanceMeters(from, to),
      duration: 0,
      approximate: false,
      steps: [{ text: 'You are at the Captain', distance: 0 }],
    };
  }

  const url = `https://router.project-osrm.org/route/v1/${profile}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return straight(from, to);
    const data = (await res.json()) as OsrmResponse;
    const route = data.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (data.code !== 'Ok' || !route || !coords?.length) return straight(from, to);
    const steps: RouteStep[] = [];
    for (const leg of route.legs ?? []) {
      for (const step of leg.steps ?? []) {
        steps.push({ text: stepText(step), distance: step.distance ?? 0 });
      }
    }
    return {
      points: coords.map(([lng, lat]) => [lat, lng]),
      distance: route.distance,
      duration: route.duration,
      approximate: false,
      steps,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return straight(from, to);
  }
}
