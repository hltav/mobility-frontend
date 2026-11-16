import { operationalJourneyFixture, previewJourneyFixture } from '../../../testing/fixtures/journey-pattern.fixture';
import {
  JourneyLineStringSchema, OperationalJourneyPatternsResponseSchema,
  PreviewJourneyPatternsResponseSchema,
} from './journey-pattern.schema';

describe('Journey pattern backend contracts', () => {
  it('parses distinct operational and preview provenance without changing coordinates or stop occurrences', () => {
    const raw = previewJourneyFixture();
    const preview = PreviewJourneyPatternsResponseSchema.parse(raw);
    const operational = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture());
    expect(preview.data.patterns[0].geometry?.coordinates).toEqual(raw.data.patterns[0].geometry.coordinates);
    expect(preview.data.patterns[0].stops.map((stop) => [stop.id, stop.pattern_sequence]))
      .toEqual([[10, 0], [11, 20], [10, 35]]);
    expect(operational.data.patterns[0].official).toBe(true);
    expect(OperationalJourneyPatternsResponseSchema.safeParse(raw).success).toBe(false);
    expect(preview.data.operational_line_id).toBeNull();
  });

  it('rejects invalid, inverted-out-of-range or non-LineString geometry', () => {
    for (const geometry of [
      { type: 'Polygon', coordinates: [[1, 2], [3, 4]] },
      { type: 'LineString', coordinates: [[1, 91], [3, 4]] },
      { type: 'LineString', coordinates: [[1, 2]] },
      { type: 'LineString', coordinates: [[NaN, 2], [3, 4]] },
    ]) expect(JourneyLineStringSchema.safeParse(geometry).success).toBe(false);
  });

  it('preserves stops when geometry is unavailable and does not fabricate a line', () => {
    const raw = previewJourneyFixture();
    const parsed = PreviewJourneyPatternsResponseSchema.parse({ data: {
      ...raw.data, patterns: raw.data.patterns.map((pattern) => ({
        ...pattern, geometry_status: 'unavailable', geometry: null, bbox: null,
      })),
    } });
    expect(parsed.data.patterns[0].geometry).toBeNull();
    expect(parsed.data.patterns[0].stops).toHaveLength(3);
  });

  it('accepts unavailable separately from an available pattern list and rejects mixed feeds', () => {
    const raw = operationalJourneyFixture();
    expect(OperationalJourneyPatternsResponseSchema.parse({ data: {
      ...raw.data, status: 'unavailable', reason: 'no_active_confirmed_pattern', patterns: [],
    } }).data.status).toBe('unavailable');
    const preview = previewJourneyFixture();
    expect(PreviewJourneyPatternsResponseSchema.safeParse({ data: {
      ...preview.data, feed_version_id: 91,
    } }).success).toBe(false);
  });
});
