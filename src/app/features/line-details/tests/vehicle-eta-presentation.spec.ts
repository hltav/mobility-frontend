import { operationalJourneyFixture } from '../../../../testing/fixtures/journey-pattern.fixture';
import { projectedStopProgressFixture } from '../../../../testing/fixtures/stop-progress.fixture';
import { OperationalJourneyPatternsResponseSchema } from '../../../core/schemas/journey-pattern.schema';
import { StopProgressResponseSchema } from '../../../core/schemas/stop-progress.schema';
import { displayEtaMinutes, vehicleEtaMinutes } from '../vehicle-eta-presentation';

const now = Date.parse('2026-11-18T12:00:00Z');
const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
  .patterns[0];
function observation(minutes: unknown, status: unknown = 'available', eta?: unknown) {
  const raw = projectedStopProgressFixture();
  return StopProgressResponseSchema.parse({
    data: {
      ...raw.data,
      vehicles: [
        {
          ...raw.data.vehicles[0],
          upcoming_stops: raw.data.vehicles[0].upcoming_stops.map((stop, index) => ({
            ...stop,
            eta_status: status,
            eta_minutes: index ? 99 : minutes,
            eta,
          })),
        },
      ],
    },
  }).data.vehicles[0];
}
describe('Vehicle ETA minutes presentation only', () => {
  it.each([
    [5, '5 min'],
    [0, '0 min'],
    [null, '—'],
    [undefined, '—'],
    [-1, '—'],
    [NaN, '—'],
    [Infinity, '—'],
    ['5', '—'],
  ])('shows backend minutes %s as %s without invalidating progress', (minutes, label) => {
    const row = observation(minutes);
    expect(displayEtaMinutes(vehicleEtaMinutes([row], 7, row.vehicle_prefix, pattern, now))).toBe(
      label,
    );
    expect(row.remaining_distance_m).toBe(350);
    expect(row.next_stop?.gtfs_stop_id).toBe('B');
  });
  it.each([
    ['available', 'sptrans', 'available', 5],
    ['available', null, null, 5],
    ['estimated', 'sptrans_anchored_distance', 'estimated', 5],
    ['estimated', 'sptrans', 'estimated', null],
    ['estimated', null, null, null],
    ['available', 'unknown', 'available', null],
    ['available', 'sptrans', 'unavailable', null],
    ['unavailable', 'sptrans', 'unavailable', null],
  ])(
    'interprets %s with source %s and nested status %s',
    (status, source, nestedStatus, expected) => {
      const eta = source === null ? null : { status: nestedStatus, source, observed_at: null };
      const row = observation(5, status, eta);
      expect(row.upcoming_stops?.[0]?.eta_status).toBe(status);
      if (eta) expect(row.upcoming_stops?.[0]?.eta).toMatchObject(eta);
      expect(vehicleEtaMinutes([row], 7, row.vehicle_prefix, pattern, now)).toBe(expected);
      expect(row.remaining_distance_m).toBe(350);
    },
  );
  it('keeps each prefix separate and never substitutes a later stop forecast', () => {
    const first = observation(5);
    const second = { ...observation(9), vehicle_prefix: 'other-test-bus' };
    expect(vehicleEtaMinutes([first, second], 7, first.vehicle_prefix, pattern, now)).toBe(5);
    expect(vehicleEtaMinutes([first, second], 7, second.vehicle_prefix, pattern, now)).toBe(9);
    expect(vehicleEtaMinutes([first, second], 7, 'missing', pattern, now)).toBeNull();
    expect(vehicleEtaMinutes([first], 8, first.vehicle_prefix, pattern, now)).toBeNull();
    expect(
      vehicleEtaMinutes([{ ...first, feed_version_id: 91 }], 7, first.vehicle_prefix, pattern, now),
    ).toBeNull();
    expect(vehicleEtaMinutes([first, first], 7, first.vehicle_prefix, pattern, now)).toBeNull();
    expect(
      vehicleEtaMinutes([first], 7, first.vehicle_prefix, { ...pattern, pattern_id: 902 }, now),
    ).toBeNull();
    const wrongStop = {
      ...first,
      upcoming_stops: first.upcoming_stops?.map((stop) => ({ ...stop, stop_id: 'wrong' })),
    };
    expect(vehicleEtaMinutes([wrongStop], 7, first.vehicle_prefix, pattern, now)).toBeNull();
    expect(
      vehicleEtaMinutes(
        [{ ...first, upcoming_stops: null }],
        7,
        first.vehicle_prefix,
        pattern,
        now,
      ),
    ).toBeNull();
  });
  it('requires available ETA and a usable next-stop observation', () => {
    const row = observation(5);
    for (const status of ['unavailable', undefined, 'unknown']) {
      const value = observation(5, status);
      // Explicitly omit the status (the helper default is available).
      if (status === undefined && value.upcoming_stops)
        value.upcoming_stops[0].eta_status = undefined;
      expect(vehicleEtaMinutes([value], 7, value.vehicle_prefix, pattern, now)).toBeNull();
    }
    for (const match_status of ['ambiguous', 'unavailable', 'stale'] as const)
      expect(
        vehicleEtaMinutes([{ ...row, match_status }], 7, row.vehicle_prefix, pattern, now),
      ).toBeNull();
    expect(
      vehicleEtaMinutes([{ ...row, next_stop: null }], 7, row.vehicle_prefix, pattern, now),
    ).toBeNull();
  });
});
