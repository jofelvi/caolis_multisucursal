const DEFAULT_API_URL = 'https://api.arenarestobar.com';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? DEFAULT_API_URL;
export const WS_URL = process.env.EXPO_PUBLIC_WS_URL ?? API_URL;

// Geofence del club (Centro Hispano, Maracay por defecto)
function parseNumber(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const GEOFENCE = {
  latitude: parseNumber(process.env.EXPO_PUBLIC_GEOFENCE_LAT, 10.2442),
  longitude: parseNumber(process.env.EXPO_PUBLIC_GEOFENCE_LNG, -67.5969),
  radiusMeters: parseNumber(process.env.EXPO_PUBLIC_GEOFENCE_RADIUS_M, 200),
};
