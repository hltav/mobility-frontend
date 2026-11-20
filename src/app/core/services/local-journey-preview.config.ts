// Explicit development-only route lookup; does not map SPTrans direction to GTFS direction.
export const localJourneyPreviewRoutes: ReadonlyArray<{
  lineIds: readonly number[]; feedVersionId: number; routeDatabaseId: number;
}> = [{ lineIds: [1, 2], feedVersionId: 1, routeDatabaseId: 971 }];

// Explicit local spatial experiments, NOT confirmed operational direction mappings.
export const localStopProgressPreviewPairs: ReadonlyArray<{ feedVersionId: number; patternId: number; lineId: number }> = [
  { feedVersionId: 1, patternId: 1655, lineId: 1 },
  { feedVersionId: 1, patternId: 1656, lineId: 2 },
];
