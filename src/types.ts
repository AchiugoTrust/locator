export type User = { id: number; username: string };

export type CaptainStatus = {
  username: string;
  code: string;
  lat: number | null;
  lng: number | null;
  updatedAt: string | null;
};

export type FindResult = {
  code: string;
  captain: string;
  lat: number | null;
  lng: number | null;
  updatedAt: string | null;
};

export type Point = { lat: number; lng: number };

export type RouteStep = { text: string; distance: number };

export type RouteLine = {
  points: [number, number][];
  distance: number;
  duration: number | null;
  approximate: boolean;
  steps: RouteStep[];
};
