import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';

export interface GeographicPoint {
  lat: number;
  lng: number;
}
export interface BrowserLocationFix {
  point: GeographicPoint;
  accuracyMeters: number;
}
export type NearbyRadiusMeters = 500 | 1000;
// Internal frontend state, not a DTO or an assertion that a regional HTTP API exists.
export type RegionalVehicleSnapshot =
  | { status: 'unavailable' }
  | { status: 'available'; vehicles: readonly RealTimeBus[] };

export function validGeographicPoint(point: GeographicPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
  );
}
export function browserLocationFix(
  coords: Pick<GeolocationCoordinates, 'latitude' | 'longitude' | 'accuracy'>,
): BrowserLocationFix | null {
  const point = { lat: coords.latitude, lng: coords.longitude };
  return validGeographicPoint(point) && Number.isFinite(coords.accuracy) && coords.accuracy >= 0
    ? { point, accuracyMeters: coords.accuracy }
    : null;
}
export function geographicDistanceMeters(from: GeographicPoint, to: GeographicPoint): number {
  if (!validGeographicPoint(from) || !validGeographicPoint(to)) return Number.POSITIVE_INFINITY;
  const radians = Math.PI / 180;
  const dLat = (to.lat - from.lat) * radians;
  const dLng = (to.lng - from.lng) * radians;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(from.lat * radians) * Math.cos(to.lat * radians) * Math.sin(dLng / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}
export function vehiclesWithinRadius(
  vehicles: readonly RealTimeBus[],
  origin: GeographicPoint,
  radius: NearbyRadiusMeters,
): RealTimeBus[] {
  const unique = new Map<string, RealTimeBus>();
  for (const bus of vehicles) {
    if (!bus.prefix.trim() || !validGeographicPoint(bus)) continue;
    const previous = unique.get(bus.prefix);
    if (
      !previous ||
      (Date.parse(bus.observed_at ?? '') || 0) >= (Date.parse(previous.observed_at ?? '') || 0)
    )
      unique.set(bus.prefix, bus);
  }
  return [...unique.values()].filter(
    (bus) => geographicDistanceMeters(origin, bus) <= radius + 1e-6,
  );
}
