import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';

export interface StopGpsFix {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}
export interface StopReferenceState {
  index: number | null;
  pending: number | null;
  since: number;
  lastTimestamp: number;
}
export const emptyStopReference = (): StopReferenceState => ({
  index: null,
  pending: null,
  since: 0,
  lastTimestamp: 0,
});
const valid = (p: { lat: number; lng: number }) =>
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lng) <= 180;
const distance = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180,
    x = (b.lat - a.lat) * r,
    y = (b.lng - a.lng) * r;
  const h = Math.sin(x / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(y / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
};
/** Proximity within one selected pattern; never vehicle matching or trip progression. */
export function updateStopReference(
  stops: JourneyPattern['stops'],
  fix: StopGpsFix | null,
  previous: StopReferenceState,
  now = Date.now(),
): StopReferenceState {
  if (
    !fix ||
    !valid(fix) ||
    !Number.isFinite(fix.accuracy) ||
    fix.accuracy < 0 ||
    fix.accuracy > 25 ||
    !Number.isFinite(fix.timestamp) ||
    now - fix.timestamp > 30000 ||
    fix.timestamp > now + 5000
  )
    return emptyStopReference();
  if (fix.timestamp <= previous.lastTimestamp) return previous;
  const ranked = stops
    .map((stop, index) => ({ index, meters: valid(stop) ? distance(fix, stop) : Infinity }))
    .sort((a, b) => a.meters - b.meters);
  const first = ranked[0],
    second = ranked[1];
  if (
    !first ||
    first.meters + fix.accuracy > 60 ||
    (second && second.meters - first.meters <= 2 * fix.accuracy + 15)
  )
    return { ...emptyStopReference(), lastTimestamp: fix.timestamp };
  if ((previous.index === null && previous.pending === null) || previous.index === first.index)
    return { index: first.index, pending: null, since: 0, lastTimestamp: fix.timestamp };
  if (previous.pending === first.index && fix.timestamp - previous.since >= 3000)
    return { index: first.index, pending: null, since: 0, lastTimestamp: fix.timestamp };
  const prior = previous.index === null ? undefined : stops[previous.index];
  return {
    index: prior && distance(fix, prior) <= 75 ? previous.index : null,
    pending: first.index,
    since: previous.pending === first.index ? previous.since : fix.timestamp,
    lastTimestamp: fix.timestamp,
  };
}
