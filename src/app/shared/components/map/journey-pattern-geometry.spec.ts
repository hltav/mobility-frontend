import { JourneyLineStringSchema, PreviewJourneyPatternsResponseSchema } from '../../../core/schemas/journey-pattern.schema';
import { GtfsPreviewSelection } from '../../../core/services/gtfs-preview-selection';
import { previewJourneyFixture } from '../../../../testing/fixtures/journey-pattern.fixture';
import { journeyLineStringToLeaflet } from './journey-pattern-geometry';

describe('GTFS rendering boundary and explicit local pattern selection', () => {
  it('converts longitude/latitude once and preserves every vertex, duplicate and order', () => {
    const raw = previewJourneyFixture().data.patterns[0].geometry;
    const geometry = JourneyLineStringSchema.parse(raw);
    expect(journeyLineStringToLeaflet(geometry)).toEqual([
      [-23.55, -46.63], [-23.54, -46.64], [-23.56, -46.65], [-23.55, -46.63],
    ]);
    expect(geometry.coordinates).toEqual(raw.coordinates);
  });

  it('selects only received patterns and resets identity when feed/route response changes', () => {
    const selection = new GtfsPreviewSelection();
    const raw = previewJourneyFixture();
    raw.data.patterns.push({ ...raw.data.patterns[0], pattern_id: 903, variant_id: 903, gtfs_direction_id: 1 });
    selection.setResponse(PreviewJourneyPatternsResponseSchema.parse(raw));
    expect(selection.selectedPattern()).toBeNull();
    selection.selectPattern(903);
    expect(selection.selectedPattern()?.gtfs_direction_id).toBe(1);
    selection.selectPattern(901);
    expect(selection.selectedPattern()?.gtfs_direction_id).toBe(0);
    expect(() => selection.selectPattern(999)).toThrow();
    selection.setResponse(null);
    expect(selection.selectedPattern()).toBeNull();
    expect(selection.patterns()).toEqual([]);
  });
});
