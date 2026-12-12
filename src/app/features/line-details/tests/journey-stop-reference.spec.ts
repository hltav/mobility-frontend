import { describe, expect, it } from 'vitest';
import { emptyStopReference, updateStopReference } from '../journey-stop-reference';

const stops = Array.from({ length: 20 }, (_, index) => ({
  id: index + 1,
  gtfs_stop_id: String(index + 1),
  name: `Parada ${index + 1}`,
  lat: -23.55 + index * 0.002,
  lng: -46.63,
  pattern_sequence: index + 1,
}));
const now = 100000;
const fix = (index: number, timestamp = now) => ({
  lat: stops[index].lat,
  lng: stops[index].lng,
  accuracy: 5,
  timestamp,
});
describe('GPS stop reference', () => {
  it.each([
    [0, 20],
    [10, 10],
    [19, 1],
  ])('slices inclusively at %i, keeping %i stops', (index, count) => {
    const state = updateStopReference(stops, fix(index), emptyStopReference(), now);
    expect(state.index).toBe(index);
    expect(stops.slice(state.index ?? 0)).toHaveLength(count);
    expect(stops).toHaveLength(20);
  });
  it('rejects ambiguous repeated occurrences, inaccurate, invalid and stale GPS', () => {
    expect(
      updateStopReference(
        [...stops, { ...stops[0], pattern_sequence: 21 }],
        fix(0),
        emptyStopReference(),
        now,
      ).index,
    ).toBeNull();
    for (const value of [
      { ...fix(0), accuracy: 50 },
      { ...fix(0), lat: NaN },
      { ...fix(0), timestamp: now - 31000 },
    ]) {
      expect(updateStopReference(stops, value, emptyStopReference(), now).index).toBeNull();
    }
  });
  it('requires stable newer positions for a changed reference and ignores old fixes', () => {
    const initial = updateStopReference(stops, fix(0), emptyStopReference(), now);
    const pending = updateStopReference(stops, fix(1, now + 1000), initial, now + 1000);
    expect(pending.index).toBeNull();
    const early = updateStopReference(stops, fix(1, now + 2000), pending, now + 2000);
    expect(early.index).toBeNull();
    const confirmed = updateStopReference(stops, fix(1, now + 4000), early, now + 4000);
    expect(confirmed.index).toBe(1);
    expect(updateStopReference(stops, fix(0), confirmed, now + 4000)).toBe(confirmed);
  });
});
