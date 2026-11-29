// Synthetic contract fixture only. Never imported by runtime code.
export function stopProgressFixture(lineId = 7, mode: 'operational' | 'preview' = 'operational') {
  return {
    data: {
      contract_version: 1,
      mode,
      source: 'processor_snapshot',
      status: 'available',
      reason: null,
      vehicles: [
        {
          vehicle_prefix: 'fixture-bus',
          operational_line_id: lineId,
          sptrans_line_id: 999,
          sptrans_direction: 1,
          observed_at: '2026-11-18T12:00:00Z',
          feed_version_id: 90,
          pattern_id: 901,
          gtfs_direction_id: 0,
          progress_fraction: 0.25,
          projected_position: { lat: -23.55, lng: -46.63 },
          shape_segment_index: 1,
          previous_stop: null,
          next_stop: {
            id: 11,
            gtfs_stop_id: 'B',
            name: 'Middle',
            pattern_sequence: 20,
            along_m: 600,
            lateral_distance_m: 2,
            ambiguous: false,
          },
          remaining_distance_m: 350,
          lateral_distance_m: 3,
          match_status: mode === 'preview' ? 'provisional' : 'matched',
          confidence_reason: 'confirmed_pattern_single_observation_candidates_only',
          passage_status: 'not_observed',
          stop_status: 'candidate_only',
        },
      ],
    },
  };
}

export function projectedStopProgressFixture() {
  const raw = stopProgressFixture();
  const row = raw.data.vehicles[0];
  return {
    data: {
      ...raw.data,
      vehicles: [
        {
          ...row,
          previous_stop: {
            id: 10,
            gtfs_stop_id: 'A',
            name: 'Origin',
            pattern_sequence: 0,
            along_m: 100,
            lateral_distance_m: 2,
            ambiguous: false,
            progress_fraction: 0.1,
          },
          next_stop: { ...row.next_stop, progress_fraction: 0.6 },
          upcoming_stops: [
            {
              stop_id: 'B',
              stop_sequence: 20,
              stop_name: 'Middle',
              distance_remaining_m: 350,
              progress_fraction: 0.6,
            },
            {
              stop_id: 'A',
              stop_sequence: 35,
              stop_name: 'Origin',
              distance_remaining_m: 650,
              progress_fraction: 0.9,
            },
          ],
        },
      ],
    },
  };
}
