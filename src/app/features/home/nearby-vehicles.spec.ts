import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import {
  browserLocationFix,
  geographicDistanceMeters,
  vehiclesWithinRadius,
} from './nearby-vehicles';

const origin = { lat: 0, lng: 0 };
function busAt(meters: number, prefix = String(meters)): RealTimeBus {
  return {
    prefix,
    lat: ((meters / 6371008.8) * 180) / Math.PI,
    lng: 0,
    accessible: false,
    status: 'moving',
  };
}
describe('Home geographic filter', () => {
  it('accepts real browser accuracy and validates coordinates including zero', () => {
    expect(browserLocationFix({ latitude: 0, longitude: 0, accuracy: 25 })).toEqual({
      point: origin,
      accuracyMeters: 25,
    });
    for (const coords of [
      { latitude: 91, longitude: 0, accuracy: 10 },
      { latitude: 0, longitude: 181, accuracy: 10 },
      { latitude: NaN, longitude: 0, accuracy: 10 },
      { latitude: 0, longitude: 0, accuracy: -1 },
      { latitude: 0, longitude: 0, accuracy: Infinity },
    ])
      expect(browserLocationFix(coords)).toBeNull();
  });
  it('calculates symmetric haversine distances and handles the date line', () => {
    expect(geographicDistanceMeters(origin, origin)).toBe(0);
    expect(geographicDistanceMeters(origin, { lat: 0, lng: 1 })).toBeCloseTo(111195.08, 1);
    expect(geographicDistanceMeters({ lat: 0, lng: 1 }, origin)).toBeCloseTo(111195.08, 1);
    expect(
      geographicDistanceMeters({ lat: 0, lng: 179.999 }, { lat: 0, lng: -179.999 }),
    ).toBeCloseTo(222.39, 1);
    expect(geographicDistanceMeters({ lat: Infinity, lng: 0 }, origin)).toBe(Infinity);
  });
  it.each([500, 1000] as const)(
    'includes the %s meter boundary and excludes points beyond it',
    (radius) => {
      const inside = busAt(radius - 0.1);
      const boundary = busAt(radius);
      const outside = busAt(radius + 0.1);
      expect(geographicDistanceMeters(origin, boundary)).toBeCloseTo(radius, 6);
      expect(vehiclesWithinRadius([inside, boundary, outside], origin, radius)).toEqual([
        inside,
        boundary,
      ]);
    },
  );
  it('keeps stable prefixes and the latest observation without mutating the source', () => {
    const latest = { ...busAt(20, 'vehicle'), observed_at: '2026-01-01T12:00:00Z' };
    const older = { ...busAt(30, 'vehicle'), observed_at: '2026-01-01T11:00:00Z' };
    const source = [latest, older, { ...busAt(10), lat: 100 }, busAt(10, '')];
    expect(vehiclesWithinRadius(source, origin, 500)).toEqual([latest]);
    expect(source).toHaveLength(4);
    expect(vehiclesWithinRadius([], origin, 1000)).toEqual([]);
  });
});
