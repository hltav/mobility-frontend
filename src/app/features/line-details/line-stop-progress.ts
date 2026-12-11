import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';
import { VehicleStopProgress } from '../../core/schemas/stop-progress.schema';
import { localStopProgressPreviewPairs } from '../../core/services/local-journey-preview.config';
import { StopProgressService } from '../../core/services/stop-progress.service';
import { displayStopName } from './journey-stop-presentation';

export interface ProgressContext {
  lineId: number;
  vehiclePrefix: string;
  pattern: JourneyPattern;
  source: 'operational' | 'local-preview';
}
@Injectable()
export class LineStopProgress {
  private readonly api = inject(StopProgressService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private revision = 0;
  private requestKey = '';
  private contextKey = '';
  readonly vehicles = signal<VehicleStopProgress[]>([]);
  readonly error = signal<number | 'contract' | null>(null);
  readonly loading = signal(false);
  readonly reason = signal<string | null>(null);
  load(context: ProgressContext | null, refresh: number) {
    const key = context
      ? `${context.source}:${context.lineId}:${context.pattern.feed_version_id}:${context.pattern.pattern_id}:${context.vehiclePrefix}`
      : '';
    const requestKey = `${key}:${refresh}`;
    if (requestKey === this.requestKey) return;
    this.requestKey = requestKey;
    this.request?.unsubscribe();
    const revision = ++this.revision;
    if (key !== this.contextKey) this.vehicles.set([]);
    this.contextKey = key;
    this.error.set(null);
    this.reason.set(null);
    this.loading.set(false);
    if (!context) {
      this.vehicles.set([]);
      return;
    }
    const { lineId, pattern, source, vehiclePrefix } = context;
    const local = localStopProgressPreviewPairs.some(
      (pair) =>
        pair.lineId === lineId &&
        pair.feedVersionId === pattern.feed_version_id &&
        pair.patternId === pattern.pattern_id,
    );
    if (
      source === 'operational' &&
      (!pattern.official || pattern.matching_status !== 'confirmed')
    ) {
      this.vehicles.set([]);
      return;
    }
    if (source === 'local-preview' && !local) {
      this.vehicles.set([]);
      return;
    }
    this.loading.set(true);
    const request =
      source === 'local-preview'
        ? this.api.getPreview(pattern.feed_version_id, pattern.pattern_id, lineId)
        : this.api.getOperational(lineId, vehiclePrefix);
    this.request = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => {
        if (revision !== this.revision) return;
        this.reason.set(result.data.reason);
        const previous = this.vehicles();
        this.vehicles.set(
          result.data.vehicles.map((value) => {
            const older = previous.find(
              (row) =>
                row.operational_line_id === value.operational_line_id &&
                row.vehicle_prefix === value.vehicle_prefix &&
                row.feed_version_id === value.feed_version_id &&
                row.pattern_id === value.pattern_id,
            );
            if (!older?.observed_at || !value.observed_at) return value;
            const observationDelta = Date.parse(value.observed_at) - Date.parse(older.observed_at);
            if (observationDelta < 0) return older;
            if (observationDelta === 0 && value.match_status === older.match_status) {
              return refreshStopEtas(older, value);
            }
            return value;
          }),
        );
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (revision !== this.revision) return;
        this.vehicles.set([]);
        this.loading.set(false);
        this.error.set(error instanceof HttpErrorResponse ? error.status : 'contract');
      },
    });
  }
}

function refreshStopEtas(previous: VehicleStopProgress, current: VehicleStopProgress) {
  if (!previous.upcoming_stops?.length) return previous;
  // Prediction snapshots can change independently of the GPS projection.
  const forecasts = new Map(current.upcoming_stops?.map((stop) => [stop.stop_sequence, stop]));
  return {
    ...previous,
    upcoming_stops: previous.upcoming_stops.map((stop) => {
      const candidate = forecasts.get(stop.stop_sequence);
      const forecast = candidate?.stop_id === stop.stop_id ? candidate : undefined;
      return {
        ...stop,
        eta_minutes: forecast?.eta_minutes,
        eta_status: forecast?.eta_status,
        eta: forecast?.eta,
      };
    }),
  };
}

export function selectedStopProgress(
  rows: VehicleStopProgress[],
  lineId: number | null,
  prefix: string | null,
  pattern: JourneyPattern | null,
) {
  if (!pattern || lineId === null || prefix === null) return null;
  const matches = rows.filter(
    (row) => row.operational_line_id === lineId && row.vehicle_prefix === prefix,
  );
  if (matches.length !== 1) return null;
  const row = matches[0];
  if (
    (row.pattern_id != null && row.pattern_id !== pattern.pattern_id) ||
    (row.feed_version_id != null && row.feed_version_id !== pattern.feed_version_id)
  )
    return null;
  return row;
}

export interface StopProgressPresentation {
  label: string;
  confidence: string;
  distance: string | null;
  direction: string | null;
  nextStopIndex: number | null;
  confirmed: boolean;
}

export function stopProgressPresentation(
  row: VehicleStopProgress | null,
  pattern: JourneyPattern | null,
  now: number,
): StopProgressPresentation {
  const empty: StopProgressPresentation = {
    label: 'Próxima parada não identificada',
    confidence: '',
    distance: null,
    direction: null,
    nextStopIndex: null,
    confirmed: false,
  };
  if (!row || !pattern) return empty;
  if (
    row.match_status === 'stale' ||
    (row.observed_at && now - Date.parse(row.observed_at) > 120000)
  )
    return { ...empty, confidence: 'Observação desatualizada' };
  const eligible =
    row.observed_at &&
    Date.parse(row.observed_at) <= now + 30000 &&
    row.feed_version_id === pattern.feed_version_id &&
    row.pattern_id === pattern.pattern_id &&
    row.stop_status === 'candidate_only' &&
    row.passage_status === 'not_observed' &&
    (row.match_status === 'matched' || row.match_status === 'provisional');
  const next = row.next_stop;
  const index =
    eligible && next && !next.ambiguous
      ? pattern.stops.findIndex(
          (stop) => stop.id === next.id && stop.pattern_sequence === next.pattern_sequence,
        )
      : -1;
  const confirmed =
    !!eligible &&
    row.match_status === 'matched' &&
    pattern.official &&
    pattern.matching_status === 'confirmed';
  const direction =
    confirmed &&
    row.sptrans_direction != null &&
    row.gtfs_direction_id != null &&
    row.gtfs_direction_id === pattern.gtfs_direction_id &&
    pattern.origin &&
    pattern.destination
      ? `${pattern.origin.name} → ${pattern.destination.name}`
      : null;
  if (index < 0) return { ...empty, direction };
  return {
    label: `Próxima parada: ${displayStopName(pattern.stops[index].name)}`,
    confidence: '',
    confirmed,
    nextStopIndex: index,
    direction,
    distance:
      row.remaining_distance_m == null
        ? null
        : `${confirmed ? 'Distância' : 'Distância estimada'}: ${Math.round(row.remaining_distance_m)} m`,
  };
}
