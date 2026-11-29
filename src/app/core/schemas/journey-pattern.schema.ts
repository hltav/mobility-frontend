import * as z from 'zod';

export const JourneyInternalIdSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const longitude = z.number().finite().min(-180).max(180);
const latitude = z.number().finite().min(-90).max(90);
export const JourneyLineStringSchema = z.object({
  type: z.literal('LineString'),
  coordinates: z.array(z.tuple([longitude, latitude])).min(2),
});
const stop = z.object({
  id: JourneyInternalIdSchema,
  gtfs_stop_id: z.string(),
  name: z.string(),
  lat: latitude,
  lng: longitude,
  pattern_sequence: z.number().int().nonnegative(),
});
const patternFields = {
  route_id: JourneyInternalIdSchema,
  gtfs_route_id: z.string(),
  pattern_id: JourneyInternalIdSchema,
  variant_id: JourneyInternalIdSchema,
  gtfs_direction_id: z.union([z.literal(0), z.literal(1)]).nullable(),
  headsign: z.string().nullable(),
  origin: stop.nullable(),
  destination: stop.nullable(),
  shape_id: JourneyInternalIdSchema.nullable(),
  gtfs_shape_id: z.string().nullable(),
  geometry_status: z.string().min(1),
  geometry: JourneyLineStringSchema.nullable(),
  bbox: z.tuple([longitude, latitude, longitude, latitude]).nullable(),
  source: z.literal('gtfs'),
  feed_source_id: JourneyInternalIdSchema,
  feed_version_id: JourneyInternalIdSchema,
  stops: z.array(stop),
};
const validGeometry = (pattern: { geometry_status: string; geometry: unknown; bbox: unknown }) =>
  pattern.geometry_status === 'valid'
    ? pattern.geometry !== null && pattern.bbox !== null
    : pattern.geometry === null && pattern.bbox === null;
const derivationFields = {
  is_derived: z.boolean().optional(),
  derived_pattern_code: z.string().regex(/^[1-9][0-9]*\.[1-9][0-9]*$/).nullish(),
  parent_pattern_id: JourneyInternalIdSchema.nullish(),
  source_feed_version_id: JourneyInternalIdSchema.nullish(),
};
const linePatternFields = { ...patternFields, ...derivationFields };
const validDerivation = (pattern: z.infer<z.ZodObject<typeof linePatternFields>>) => {
  if (!pattern.is_derived) {
    return pattern.derived_pattern_code == null && pattern.parent_pattern_id == null &&
      pattern.source_feed_version_id == null;
  }
  return pattern.parent_pattern_id != null && pattern.source_feed_version_id != null &&
    pattern.pattern_id !== pattern.parent_pattern_id && pattern.feed_version_id !== pattern.source_feed_version_id &&
    pattern.variant_id === pattern.pattern_id && pattern.shape_id !== null && !!pattern.gtfs_shape_id &&
    pattern.derived_pattern_code?.startsWith(`${pattern.parent_pattern_id}.`) === true;
};
const orderedOccurrences = ({ stops }: { stops: z.infer<typeof stop>[] }) => stops.every(
  (entry, index) => index === 0 || entry.pattern_sequence > stops[index - 1].pattern_sequence,
);
export const OperationalJourneyPatternSchema = z.object({
  ...linePatternFields,
  publication_status: z.literal('active'),
  matching_status: z.literal('confirmed'),
  official: z.literal(true),
}).refine(validGeometry, 'Inconsistent geometry status.')
  .refine(validDerivation, 'Inconsistent pattern derivation.')
  .refine(orderedOccurrences, 'Stops must retain occurrence order.');

const experimentalPatternFields = {
  publication_status: z.literal('preview'),
  matching_status: z.literal('unverified'),
  official: z.literal(false),
};
export const PreviewJourneyPatternSchema = z.object({
  ...patternFields,
  ...experimentalPatternFields,
}).refine(validGeometry, 'Inconsistent geometry status.');
const LinePreviewJourneyPatternSchema = z.object({
  ...linePatternFields,
  ...experimentalPatternFields,
}).refine(validGeometry, 'Inconsistent geometry status.')
  .refine(validDerivation, 'Inconsistent pattern derivation.')
  .refine(orderedOccurrences, 'Stops must retain occurrence order.');
const availability = (data: { status: string; reason: unknown; patterns: unknown[] }) =>
  data.status === 'available'
    ? data.reason === null && data.patterns.length > 0
    : data.reason !== null && data.patterns.length === 0;
const lineResponseFields = {
  contract_version: z.literal(1),
  line: z.object({
    id: JourneyInternalIdSchema,
    code: z.string(),
    sptrans_line_id: z.number().int(),
    sptrans_direction: z.union([z.literal(1), z.literal(2)]).nullable(),
  }),
  status: z.enum(['available', 'unavailable']),
};
export const OperationalJourneyPatternsResponseSchema = z.object({
  data: z.object({
    ...lineResponseFields,
    mode: z.never().optional(),
    preview_only: z.never().optional(),
    official: z.never().optional(),
    operational_mapping_confirmed: z.never().optional(),
    reason: z.literal('no_active_confirmed_pattern').nullable(),
    patterns: z.array(OperationalJourneyPatternSchema),
  }).refine(availability, 'Inconsistent availability.'),
});
const ExperimentalLineJourneyPatternsResponseSchema = z.object({
  data: z.object({
    ...lineResponseFields,
    mode: z.literal('preview'),
    preview_only: z.literal(true),
    official: z.literal(false),
    operational_mapping_confirmed: z.literal(false),
    reason: z.enum([
      'no_gtfs_preview_candidate', 'ambiguous_gtfs_derivation', 'ambiguous_gtfs_preview_candidate',
    ]).nullable(),
    patterns: z.array(LinePreviewJourneyPatternSchema).max(1),
  }).refine(availability, 'Inconsistent preview availability.'),
});
export const LinePreviewJourneyPatternsResponseSchema = z.union([
  OperationalJourneyPatternsResponseSchema,
  ExperimentalLineJourneyPatternsResponseSchema,
]);
export const PreviewJourneyPatternsResponseSchema = z.object({
  data: z.object({
    contract_version: z.literal(1),
    mode: z.literal('preview'),
    operational_line_id: z.null(),
    sptrans_direction: z.null(),
    feed_version_id: JourneyInternalIdSchema,
    route_id: JourneyInternalIdSchema,
    status: z.enum(['available', 'unavailable']),
    reason: z.literal('ready_feed_route_not_found').nullable(),
    patterns: z.array(PreviewJourneyPatternSchema),
  }).refine(availability, 'Inconsistent availability.').refine(
    (data) => data.patterns.every((pattern) =>
      pattern.feed_version_id === data.feed_version_id && pattern.route_id === data.route_id),
    'Pattern outside the requested feed/route.',
  ),
});
export type JourneyLineString = z.infer<typeof JourneyLineStringSchema>;
export type OperationalJourneyPatternsResponse = z.infer<typeof OperationalJourneyPatternsResponseSchema>;
export type PreviewJourneyPatternsResponse = z.infer<typeof PreviewJourneyPatternsResponseSchema>;
export type PreviewJourneyPattern = z.infer<typeof PreviewJourneyPatternSchema>;
export type LinePreviewJourneyPatternsResponse = z.infer<typeof LinePreviewJourneyPatternsResponseSchema>;
export type LineJourneyPattern = LinePreviewJourneyPatternsResponse['data']['patterns'][number];
export type JourneyPattern = PreviewJourneyPattern | LineJourneyPattern;
