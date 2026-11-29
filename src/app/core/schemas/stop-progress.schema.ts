import * as z from 'zod';
import { JourneyInternalIdSchema } from './journey-pattern.schema';

const meters = z.number().finite().nonnegative();
const fraction = z.number().finite().min(0).max(1);
// ETA is optional presentation data; malformed ETA must not discard GPS/progress.
const etaMinutes = meters.nullish().catch(null);
const etaStatus = z.enum(['available', 'estimated', 'unavailable']).nullish().catch(null);
const eta = z
  .object({
    status: etaStatus,
    source: z.string().nullish(),
    reason: z.string().nullish(),
    reference_stop_code: z.number().int().positive().nullish(),
    predicted_arrival_at: z.string().datetime({ offset: true }).nullish(),
    eta_seconds: meters.nullish(),
    eta_minutes: etaMinutes,
    observed_at: z.string().datetime({ offset: true }).nullish(),
  })
  .nullish()
  .catch(null);
const stop = z.object({
  id: JourneyInternalIdSchema,
  gtfs_stop_id: z.string(),
  name: z.string(),
  pattern_sequence: z.number().int().nonnegative(),
  along_m: meters,
  progress_fraction: fraction.nullish(),
  lateral_distance_m: meters,
  ambiguous: z.boolean(),
});
const upcomingStop = z.object({
  stop_id: z.string().nullable(),
  stop_sequence: z.number().int().nonnegative(),
  stop_name: z.string().nullable(),
  distance_remaining_m: meters.nullish(),
  progress_fraction: fraction.nullish(),
  eta_minutes: etaMinutes,
  eta_status: etaStatus,
  eta,
});
export const UpcomingStopsSchema = z.array(upcomingStop).refine(
  (stops) =>
    stops.every((stop, index) => {
      if (index === 0) return true;
      const previous = stops[index - 1];
      return (
        stop.stop_sequence > previous.stop_sequence &&
        (stop.progress_fraction == null ||
          previous.progress_fraction == null ||
          stop.progress_fraction >= previous.progress_fraction ||
          // VehicleProgressService permits up to 1 m of stop-projection noise.
          // Keep official occurrence order and the original values; never sort by fraction.
          (stop.distance_remaining_m != null &&
            previous.distance_remaining_m != null &&
            stop.distance_remaining_m <= previous.distance_remaining_m &&
            previous.distance_remaining_m - stop.distance_remaining_m <= 1))
      );
    }),
  'Upcoming stops must retain strict occurrence order.',
);
export const VehicleStopProgressSchema = z.object({
  vehicle_prefix: z.string().nullable(),
  operational_line_id: JourneyInternalIdSchema,
  sptrans_line_id: z.number().int(),
  sptrans_direction: z.union([z.literal(1), z.literal(2)]).nullish(),
  observed_at: z.string().datetime({ offset: true }).nullish(),
  feed_version_id: JourneyInternalIdSchema.nullish(),
  pattern_id: JourneyInternalIdSchema.nullish(),
  gtfs_direction_id: z.union([z.literal(0), z.literal(1)]).nullish(),
  progress_fraction: z.number().finite().min(0).max(1).nullish(),
  projected_position: z
    .object({
      lat: z.number().finite().min(-90).max(90),
      lng: z.number().finite().min(-180).max(180),
    })
    .nullish(),
  shape_segment_index: z.number().int().nonnegative().nullish(),
  upcoming_stops: UpcomingStopsSchema.nullish(),
  previous_stop: stop.nullish(),
  next_stop: stop.nullish(),
  remaining_distance_m: meters.nullish(),
  lateral_distance_m: meters.nullish(),
  match_status: z.enum(['matched', 'provisional', 'ambiguous', 'unavailable', 'stale']).nullish(),
  confidence_reason: z.string().nullish(),
  passage_status: z.literal('not_observed').nullish(),
  stop_status: z.literal('candidate_only').nullish(),
});
export const StopProgressResponseSchema = z.object({
  data: z.object({
    contract_version: z.literal(1),
    mode: z.enum(['operational', 'preview']),
    source: z.literal('processor_snapshot'),
    status: z.enum(['available', 'unavailable']),
    reason: z.string().nullable(),
    vehicles: z.array(VehicleStopProgressSchema),
  }),
});
export type VehicleStopProgress = z.infer<typeof VehicleStopProgressSchema>;
export type StopProgressResponse = z.infer<typeof StopProgressResponseSchema>;
