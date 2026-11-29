/** Display context already validated by the consumer; never a transport DTO. */
export interface BusPopupProgress {
  lineId: number;
  vehiclePrefix: string;
  feedVersionId: number;
  patternId: number;
  label: string;
  distance: string | null;
  direction: string | null;
}
