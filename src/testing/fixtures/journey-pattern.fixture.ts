// Synthetic unit fixtures based on the documented envelope; never imported by runtime.
export function previewJourneyFixture() {
  const stops = [
    { id: 10, gtfs_stop_id: 'A', name: 'Origin', lat: -23.55, lng: -46.63, pattern_sequence: 0 },
    { id: 11, gtfs_stop_id: 'B', name: 'Middle', lat: -23.56, lng: -46.65, pattern_sequence: 20 },
    { id: 10, gtfs_stop_id: 'A', name: 'Origin', lat: -23.55, lng: -46.63, pattern_sequence: 35 },
  ];
  return { data: {
    contract_version: 1, mode: 'preview', operational_line_id: null, sptrans_direction: null,
    feed_version_id: 90, route_id: 900, status: 'available', reason: null,
    patterns: [{
      route_id: 900, gtfs_route_id: 'fixture-route', pattern_id: 901, variant_id: 901,
      gtfs_direction_id: 0, headsign: null, origin: stops[0], destination: stops[2],
      shape_id: 902, gtfs_shape_id: 'fixture-shape', geometry_status: 'valid',
      geometry: { type: 'LineString', coordinates: [
        [-46.63, -23.55], [-46.64, -23.54], [-46.65, -23.56], [-46.63, -23.55],
      ] },
      bbox: [-46.65, -23.56, -46.63, -23.54], source: 'gtfs', feed_source_id: 9,
      feed_version_id: 90, publication_status: 'preview', matching_status: 'unverified',
      official: false, stops,
    }],
  } };
}

export function operationalJourneyFixture() {
  const preview = previewJourneyFixture();
  return { data: {
    contract_version: 1,
    line: { id: 7, code: 'fixture-line', sptrans_line_id: 999, sptrans_direction: 1 },
    status: 'available', reason: null,
    patterns: preview.data.patterns.map((pattern) => ({
      ...pattern, publication_status: 'active', matching_status: 'confirmed', official: true,
    })),
  } };
}

// Reference COUNTS only: synthetic shapes/stops, not the real 8000-1 dataset.
export function referenceJourneyFixture() {
  const raw = previewJourneyFixture();
  const base = raw.data.patterns[0];
  raw.data.patterns = [[19, 170], [17, 197]].map(([stopCount, pointCount], index) => {
    const stops = Array.from({ length: stopCount }, (_, sequence) => ({
      ...base.stops[sequence % base.stops.length], pattern_sequence: sequence * 2,
    }));
    return {
      ...base, pattern_id: 901 + index, variant_id: 901 + index,
      gtfs_direction_id: index, shape_id: 910 + index,
      origin: stops[0], destination: stops[stops.length - 1], stops,
      geometry: { type: 'LineString', coordinates: Array.from({ length: pointCount }, (_, vertex) => [
        -46.63 + vertex * 0.00001, -23.55 + Math.sin(vertex / 10) * 0.001,
      ]) },
    };
  });
  return raw;
}

// Validated reference IDENTITIES/COUNTS; coordinates remain synthetic unit-test data.
export function localRoute971Fixture() {
  const raw = referenceJourneyFixture();
  raw.data.feed_version_id = 1;
  raw.data.route_id = 971;
  raw.data.patterns = raw.data.patterns.map((pattern, index) => ({
    ...pattern, feed_version_id: 1, route_id: 971,
    pattern_id: 1655 + index, variant_id: 1655 + index, shape_id: 70234 + index,
  }));
  return raw;
}
