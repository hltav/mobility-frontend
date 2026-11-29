import { JourneyLineString } from '../../../core/schemas/journey-pattern.schema';

// Rendering boundary only: preserve every vertex, occurrence and its order.
export function journeyLineStringToLeaflet(geometry: JourneyLineString): [number, number][] {
  return geometry.coordinates.map(
    ([longitude, latitude]): [number, number] => [latitude, longitude],
  );
}
