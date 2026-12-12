import { operationalJourneyFixture } from '../../../../testing/fixtures/journey-pattern.fixture';
import { projectedStopProgressFixture } from '../../../../testing/fixtures/stop-progress.fixture';
import { OperationalJourneyPatternsResponseSchema } from '../../../core/schemas/journey-pattern.schema';
import { StopProgressResponseSchema } from '../../../core/schemas/stop-progress.schema';
import { journeyVehicleSegment, upcomingJourneyDistances } from '../journey-vehicle-progress';

const pattern = () =>
  OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data.patterns[0];
const row = () => StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
const now = Date.parse('2026-11-18T12:00:00Z');
describe('Vehicle projection on the official stop sequence', () => {
  it.each([
    [0.1, 0],
    [0.35, 0.5],
    [0.6, 1],
  ])('normalizes backend fraction %s to %s', (progress_fraction, position) => {
    const segment = journeyVehicleSegment({ ...row(), progress_fraction }, pattern(), now);
    expect(segment?.position).toBeCloseTo(position);
    expect(segment?.previousIndex).toBe(0);
    expect(segment?.nextIndex).toBe(1);
  });
  it('uses the documented approximately 81.7 percent sample only as a unit-test reference', () => {
    const value = row();
    if (!value.previous_stop || !value.next_stop) throw new Error('Missing fixture segment');
    const segment = journeyVehicleSegment(
      {
        ...value,
        match_status: 'provisional',
        progress_fraction: 0.7249403129413091,
        previous_stop: { ...value.previous_stop, progress_fraction: 0.6878914238257606 },
        next_stop: { ...value.next_stop, progress_fraction: 0.7332152971064441 },
      },
      pattern(),
      now,
    );
    expect(segment?.position).toBeCloseTo(0.817, 3);
    expect(segment?.estimated).toBe(true);
    expect(
      journeyVehicleSegment(
        { ...value, previous_stop: { ...value.previous_stop, progress_fraction: 0.8 } },
        pattern(),
        now,
      )?.position,
    ).toBeNull();
  });
  it('does not fabricate a position when stop fractions are missing or equal', () => {
    const value = row();
    if (!value.previous_stop || !value.next_stop) throw new Error('Missing fixture segment');
    expect(
      journeyVehicleSegment(
        { ...value, previous_stop: { ...value.previous_stop, progress_fraction: null } },
        pattern(),
        now,
      )?.position,
    ).toBeNull();
    expect(
      journeyVehicleSegment(
        { ...value, previous_stop: { ...value.previous_stop, progress_fraction: 0.6 } },
        pattern(),
        now,
      )?.position,
    ).toBeNull();
  });
  it('maps upcoming GTFS text IDs and occurrence sequences, never names', () => {
    expect([...upcomingJourneyDistances(row(), pattern(), now)]).toEqual([
      [20, 350],
      [35, 650],
    ]);
    const value = row();
    const wrong = {
      stop_id: 'wrong',
      stop_sequence: 20,
      stop_name: 'Middle',
      progress_fraction: 0.6,
      distance_remaining_m: 10,
    };
    expect(
      upcomingJourneyDistances({ ...value, upcoming_stops: [wrong] }, pattern(), now).size,
    ).toBe(0);
    expect(upcomingJourneyDistances({ ...value, feed_version_id: 91 }, pattern(), now).size).toBe(
      0,
    );
  });
  it.each(['ambiguous', 'unavailable', 'stale'] as const)(
    'hides progress for %s',
    (match_status) => {
      expect(journeyVehicleSegment({ ...row(), match_status }, pattern(), now)).toBeNull();
    },
  );
  it('retains provisional estimates without asserting passage and rejects expired observations', () => {
    expect(
      journeyVehicleSegment({ ...row(), match_status: 'provisional' }, pattern(), now)?.estimated,
    ).toBe(true);
    expect(journeyVehicleSegment(row(), pattern(), now + 121000)).toBeNull();
  });
  it('advances to the next official segment and uses the updated distances', () => {
    const value = row();
    if (!value.next_stop) throw new Error('Missing fixture next stop');
    const advanced = {
      ...value,
      progress_fraction: 0.75,
      previous_stop: value.next_stop,
      next_stop: {
        ...value.next_stop,
        id: 10,
        gtfs_stop_id: 'A',
        pattern_sequence: 35,
        progress_fraction: 0.9,
      },
      upcoming_stops: [
        {
          stop_id: 'A',
          stop_sequence: 35,
          stop_name: 'Origin',
          distance_remaining_m: 150,
          progress_fraction: 0.9,
        },
      ],
    };
    expect(journeyVehicleSegment(advanced, pattern(), now)?.previousIndex).toBe(1);
    expect(journeyVehicleSegment(advanced, pattern(), now)?.nextIndex).toBe(2);
    expect(journeyVehicleSegment(advanced, pattern(), now)?.position).toBeCloseTo(0.5);
    expect([...upcomingJourneyDistances(advanced, pattern(), now)]).toEqual([[35, 150]]);
  });
});
