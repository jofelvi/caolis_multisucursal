import * as Location from 'expo-location';
import { GEOFENCE } from '../config/env';
import { GpsCoordinates } from '../types';

// Radio de la Tierra en metros
const EARTH_RADIUS_METERS = 6_371_000;

/**
 * Calcula la distancia entre dos puntos GPS usando la formula de Haversine.
 * Retorna la distancia en metros.
 */
const haversineDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
};

export const locationService = {
  /**
   * Solicita permisos de ubicacion al usuario.
   */
  async requestPermissions(): Promise<boolean> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  },

  /**
   * Obtiene la ubicacion actual con alta precision.
   */
  async getCurrentLocation(): Promise<GpsCoordinates> {
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy ?? 0,
    };
  },

  /**
   * Verifica si las coordenadas estan dentro del geofence del club.
   */
  async isWithinGeofence(coords: GpsCoordinates): Promise<boolean> {
    const distance = haversineDistance(
      coords.latitude,
      coords.longitude,
      GEOFENCE.latitude,
      GEOFENCE.longitude,
    );
    return distance <= GEOFENCE.radiusMeters;
  },

  /**
   * Retorna la distancia en metros desde el centro del club.
   */
  async getDistanceFromClub(coords: GpsCoordinates): Promise<number> {
    return haversineDistance(
      coords.latitude,
      coords.longitude,
      GEOFENCE.latitude,
      GEOFENCE.longitude,
    );
  },

  /**
   * No-op: la config es de build time (env vars). Se mantiene por retrocompat.
   */
  invalidateGeofenceCache(): void {
    // no-op — la configuracion viene de variables EXPO_PUBLIC_*
  },
};
