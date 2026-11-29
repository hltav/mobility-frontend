import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';
import { VehicleStopProgress } from '../../core/schemas/stop-progress.schema';
import { selectedStopProgress, stopProgressPresentation } from './line-stop-progress';

/** Display only: reuse the loaded batch and the existing next-stop eligibility rules. */
export function vehicleEtaMinutes(
  rows: VehicleStopProgress[],
  lineId: number | null,
  prefix: string | null,
  pattern: JourneyPattern | null,
  now: number,
): number | null {
  const row = selectedStopProgress(rows, lineId, prefix, pattern);
  const index = stopProgressPresentation(row, pattern, now).nextStopIndex;
  if (!row || !pattern || index === null) return null;
  const stop = pattern.stops[index];
  if (
    row.next_stop?.gtfs_stop_id !== stop.gtfs_stop_id ||
    pattern.stops.filter(
      (item) =>
        item.gtfs_stop_id === stop.gtfs_stop_id && item.pattern_sequence === stop.pattern_sequence,
    ).length !== 1
  )
    return null;
  const forecasts = (row.upcoming_stops ?? []).filter(
    (item) => item.stop_id === stop.gtfs_stop_id && item.stop_sequence === stop.pattern_sequence,
  );
  if (forecasts.length !== 1) return null;
  const forecast = forecasts[0];
  const status = forecast.eta_status;
  const source = forecast.eta?.source;
  const usableForecast = status === 'available'
    ? source == null || source === 'sptrans'
    : status === 'estimated' && source === 'sptrans_anchored_distance';
  return usableForecast &&
    (forecast.eta?.status == null || forecast.eta.status === status) &&
    typeof forecast.eta_minutes === 'number' &&
    Number.isFinite(forecast.eta_minutes) &&
    forecast.eta_minutes >= 0
    ? forecast.eta_minutes
    : null;
}

export function displayEtaMinutes(minutes: number | null): string {
  return typeof minutes === 'number' && Number.isFinite(minutes) && minutes >= 0
    ? `${minutes} min`
    : '—';
}
