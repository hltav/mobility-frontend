import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';
import { VehicleStopProgress } from '../../core/schemas/stop-progress.schema';
import { stopProgressPresentation } from './line-stop-progress';

/** Values locate a projection, never prove that a stop was served. */
export function journeyVehicleSegment(
  row: VehicleStopProgress | null,
  pattern: JourneyPattern | null,
  now: number,
) {
  if (!row || !pattern) return null;
  const view = stopProgressPresentation(row, pattern, now);
  const next = row.next_stop;
  const previous = row.previous_stop;
  if (view.nextStopIndex === null || !previous || !next || previous.ambiguous || next.ambiguous)
    return null;
  const previousIndex = pattern.stops.findIndex(
    (stop) =>
      stop.id === previous.id &&
      stop.gtfs_stop_id === previous.gtfs_stop_id &&
      stop.pattern_sequence === previous.pattern_sequence,
  );
  if (
    previousIndex < 0 ||
    previousIndex + 1 !== view.nextStopIndex ||
    pattern.stops[view.nextStopIndex].gtfs_stop_id !== next.gtfs_stop_id
  )
    return null;
  const start = previous.progress_fraction;
  const end = next.progress_fraction;
  const vehicle = row.progress_fraction;
  const valid = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
  const position =
    valid(start) && valid(end) && valid(vehicle) && end > start
      ? Math.max(0, Math.min(1, (vehicle - start) / (end - start)))
      : null;
  return { previousIndex, nextIndex: view.nextStopIndex, position, estimated: !view.confirmed };
}

export function upcomingJourneyDistances(
  row: VehicleStopProgress | null,
  pattern: JourneyPattern | null,
  now: number,
) {
  const distances = new Map<number, number>();
  if (!row || !pattern) return distances;
  const nextIndex = stopProgressPresentation(row, pattern, now).nextStopIndex;
  if (nextIndex === null) return distances;
  if (row.upcoming_stops == null && row.remaining_distance_m != null)
    distances.set(pattern.stops[nextIndex].pattern_sequence, row.remaining_distance_m);
  let lastIndex = nextIndex - 1;
  for (const upcoming of row.upcoming_stops ?? []) {
    const index = pattern.stops.findIndex(
      (stop) =>
        stop.gtfs_stop_id === upcoming.stop_id && stop.pattern_sequence === upcoming.stop_sequence,
    );
    if (index !== lastIndex + 1) return new Map<number, number>();
    lastIndex = index;
    if (upcoming.distance_remaining_m != null)
      distances.set(upcoming.stop_sequence, upcoming.distance_remaining_m);
  }
  return distances;
}
