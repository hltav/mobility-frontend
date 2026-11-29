import {
  projectedStopProgressFixture,
  stopProgressFixture,
} from '../../../testing/fixtures/stop-progress.fixture';
import { StopProgressResponseSchema } from './stop-progress.schema';

describe('Stop progress Laravel envelope', () => {
  it('parses operational and preview envelopes without promoting stop candidates', () => {
    for (const mode of ['operational', 'preview'] as const) {
      const result = StopProgressResponseSchema.parse(stopProgressFixture(7, mode));
      expect(result.data.vehicles[0].stop_status).toBe('candidate_only');
      expect(result.data.vehicles[0].passage_status).toBe('not_observed');
    }
  });
  it('preserves nulls and absent optional telemetry', () => {
    const raw = stopProgressFixture();
    const row = {
      ...raw.data.vehicles[0],
      observed_at: null,
      pattern_id: null,
      feed_version_id: null,
      next_stop: null,
      projected_position: null,
      progress_fraction: null,
      remaining_distance_m: null,
    };
    const parsed = StopProgressResponseSchema.parse({ data: { ...raw.data, vehicles: [row] } });
    expect(parsed.data.vehicles[0].next_stop).toBeNull();
    expect(parsed.data.vehicles[0].progress_fraction).toBeNull();
    expect(
      StopProgressResponseSchema.safeParse({
        data: {
          ...raw.data,
          vehicles: [{ vehicle_prefix: null, operational_line_id: 7, sptrans_line_id: 999 }],
        },
      }).success,
    ).toBe(true);
  });
  it('rejects unknown statuses, malformed envelopes and fabricated distance', () => {
    const raw = stopProgressFixture();
    expect(StopProgressResponseSchema.safeParse(raw.data).success).toBe(false);
    for (const patch of [
      { match_status: 'confirmed' },
      { remaining_distance_m: -1 },
      { progress_fraction: 1.1 },
      { passage_status: 'passed' },
    ]) {
      expect(
        StopProgressResponseSchema.safeParse({
          data: { ...raw.data, vehicles: [{ ...raw.data.vehicles[0], ...patch }] },
        }).success,
      ).toBe(false);
    }
  });
  it('preserves upcoming null, empty and textual GTFS identifiers without zero defaults', () => {
    const raw = projectedStopProgressFixture();
    for (const upcoming_stops of [null, []]) {
      const result = StopProgressResponseSchema.parse({
        data: { ...raw.data, vehicles: [{ ...raw.data.vehicles[0], upcoming_stops }] },
      });
      expect(result.data.vehicles[0].upcoming_stops).toEqual(upcoming_stops);
    }
    const result = StopProgressResponseSchema.parse(raw);
    expect(result.data.vehicles[0].upcoming_stops?.map((stop) => stop.stop_sequence)).toEqual([
      20, 35,
    ]);
    const upcoming = {
      ...raw.data.vehicles[0].upcoming_stops[0],
      stop_id: '000B',
      distance_remaining_m: null,
    };
    const parsed = StopProgressResponseSchema.parse({
      data: { ...raw.data, vehicles: [{ ...raw.data.vehicles[0], upcoming_stops: [upcoming] }] },
    });
    expect(parsed.data.vehicles[0].upcoming_stops?.[0].stop_id).toBe('000B');
    expect(parsed.data.vehicles[0].upcoming_stops?.[0].distance_remaining_m).toBeNull();
  });
  it.each([0.5, 1])(
    'preserves Laravel projection noise of %s metres without changing GTFS order or confidence',
    (noise) => {
      const raw = projectedStopProgressFixture();
      const row = raw.data.vehicles[0];
      const upcoming_stops = [
        { ...row.upcoming_stops[0], progress_fraction: 0.6, distance_remaining_m: 350 },
        {
          ...row.upcoming_stops[1],
          progress_fraction: 0.6 - noise / 1000,
          distance_remaining_m: 350 - noise,
        },
      ];
      const result = StopProgressResponseSchema.parse({
        data: { ...raw.data, vehicles: [{ ...row, match_status: 'provisional', upcoming_stops }] },
      });
      expect(result.data.vehicles[0].upcoming_stops).toEqual(upcoming_stops);
      expect(result.data.vehicles[0].match_status).toBe('provisional');
      expect(result.data.vehicles[0].passage_status).toBe('not_observed');
      expect(result.data.vehicles[0].stop_status).toBe('candidate_only');
      for (const invalid of [
        [...upcoming_stops].reverse(),
        [upcoming_stops[0], { ...upcoming_stops[1], distance_remaining_m: 348.9 }],
        [upcoming_stops[0], { ...upcoming_stops[1], distance_remaining_m: null }],
      ]) {
        expect(
          StopProgressResponseSchema.safeParse({
            data: { ...raw.data, vehicles: [{ ...row, upcoming_stops: invalid }] },
          }).success,
        ).toBe(false);
      }
    },
  );

  it('rejects upcoming occurrences out of order and invalid distances or fractions', () => {
    const raw = projectedStopProgressFixture();
    const row = raw.data.vehicles[0];
    for (const upcoming_stops of [
      [...row.upcoming_stops].reverse(),
      [{ ...row.upcoming_stops[0], distance_remaining_m: -1 }],
      [{ ...row.upcoming_stops[0], distance_remaining_m: Infinity }],
      [{ ...row.upcoming_stops[0], progress_fraction: NaN }],
      [{ ...row.upcoming_stops[0], progress_fraction: 2 }],
    ])
      expect(
        StopProgressResponseSchema.safeParse({
          data: { ...raw.data, vehicles: [{ ...row, upcoming_stops }] },
        }).success,
      ).toBe(false);
  });
});
