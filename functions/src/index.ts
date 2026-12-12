/**
 * Firebase Cloud Functions reference implementation for PS04 Emergency SOS Coordination.
 * Deployable under Firebase Blaze/Functions runtime alongside firestore.rules.
 */

const EARTH_RADIUS_METERS = 6371000;

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_METERS * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function isWithinIncidentCluster(
  anchor: { latitude: number; longitude: number; timestampMs: number },
  candidate: { latitude: number; longitude: number; timestampMs: number },
  radiusMeters = 500,
  windowSeconds = 300
): boolean {
  const dtSeconds = Math.abs(candidate.timestampMs - anchor.timestampMs) / 1000;
  if (dtSeconds > windowSeconds) return false;
  return haversineMeters(anchor.latitude, anchor.longitude, candidate.latitude, candidate.longitude) <= radiusMeters;
}

export const FUNCTIONS_MODULE_INFO = {
  service: 'sosemergency-functions',
  simulationMode: true,
} as const;
