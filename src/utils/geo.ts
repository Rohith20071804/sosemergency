const EARTH_RADIUS_METERS = 6371000;

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);

  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function estimateTravelEtaSeconds(
  distanceMeters: number,
  assumedSpeedMps = 8.33
): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return 0;
  const speed = Math.max(0.5, assumedSpeedMps);
  return Math.max(1, Math.round(distanceMeters / speed));
}

export function formatDistance(distanceMeters: number | null | undefined): string {
  if (distanceMeters === null || distanceMeters === undefined || !Number.isFinite(distanceMeters)) {
    return 'Distance --';
  }
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(2)} km`;
}

export function formatEtaEstimate(etaSeconds: number | null | undefined): string {
  if (etaSeconds === null || etaSeconds === undefined || !Number.isFinite(etaSeconds)) {
    return 'ETA --';
  }
  if (etaSeconds < 60) {
    return `~${Math.max(1, Math.round(etaSeconds))}s (estimate)`;
  }
  const mins = Math.max(1, Math.round(etaSeconds / 60));
  return `~${mins} min (estimate)`;
}
