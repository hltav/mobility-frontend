import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subscription, catchError, exhaustMap, interval, startWith } from 'rxjs';
import { OperationalJourneyPatternsResponse } from '../../core/schemas/journey-pattern.schema';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import { JourneyPatternsService } from '../../core/services/journey-patterns.service';
import {
  InvalidPositionsEnvelopeError,
  RealtimeService,
} from '../../core/services/real-time.service';
import { validGeographicPoint } from './nearby-vehicles';

type OperationalPattern = OperationalJourneyPatternsResponse['data']['patterns'][number];

/** Home loads one operational line, never a synthetic regional fleet or preview mapping. */
@Injectable()
export class HomeLineMap {
  private readonly journeys = inject(JourneyPatternsService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private requests = new Subscription();
  private currentId: number | null = null;
  private pollVehicles = true;
  readonly patterns = signal<OperationalPattern[]>([]);
  private readonly patternKey = signal('');
  readonly value = this.patternKey.asReadonly();
  readonly pattern = computed(
    () => this.patterns().find((p) => this.key(p) === this.patternKey()) ?? null,
  );
  readonly buses = signal<RealTimeBus[]>([]);
  readonly journeyState = signal<'idle' | 'loading' | 'available' | 'unavailable' | 'error'>(
    'idle',
  );
  readonly vehicleState = signal<'idle' | 'loading' | 'available' | 'error'>('idle');
  readonly journeyMessage = signal('');
  readonly vehicleMessage = signal('');

  key(pattern: OperationalPattern) {
    return `${pattern.feed_version_id}:${pattern.pattern_id}`;
  }
  label(pattern: OperationalPattern) {
    return `${pattern.origin?.name ?? 'Origem não informada'} → ${pattern.destination?.name ?? pattern.headsign ?? 'Destino não informado'}`;
  }
  selectPattern(key: string) {
    if (this.patterns().some((p) => this.key(p) === key)) this.patternKey.set(key);
  }
  load(id: number | null, pollVehicles = true) {
    if (id === this.currentId) return;
    this.currentId = id;
    this.pollVehicles = pollVehicles;
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.patterns.set([]);
    this.patternKey.set('');
    this.buses.set([]);
    this.journeyMessage.set('');
    this.vehicleMessage.set('');
    this.journeyState.set(id === null ? 'idle' : 'loading');
    this.vehicleState.set(id === null ? 'idle' : 'loading');
    if (id === null) return;

    this.requests.add(
      this.journeys
        .getOperational(id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: ({ data }) => {
            this.patterns.set(data.patterns);
            const first =
              data.patterns.find((p) => p.geometry_status === 'valid') ?? data.patterns[0];
            this.patternKey.set(first ? this.key(first) : '');
            this.journeyState.set(data.status);
            this.journeyMessage.set(
              data.status === 'unavailable'
                ? 'Percurso GTFS indisponível: requer publicação ativa e vínculo confirmado.'
                : '',
            );
          },
          error: (error: unknown) => {
            this.journeyState.set('error');
            this.journeyMessage.set(this.errorMessage('carregar o percurso GTFS', error));
          },
        }),
    );
    if (!pollVehicles) {
      this.vehicleState.set('idle');
      return;
    }
    this.requests.add(
      interval(10000)
        .pipe(
          startWith(0),
          // One request at a time; changing line cancels the timer and any pending HTTP.
          exhaustMap(() =>
            this.realtime.getBuses(id, { strict: true }).pipe(
              catchError((error: unknown) => {
                if (!(error instanceof InvalidPositionsEnvelopeError)) this.buses.set([]);
                this.vehicleState.set('error');
                this.vehicleMessage.set(
                  this.errorMessage('atualizar as posições dos ônibus', error),
                );
                return EMPTY;
              }),
            ),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((buses) => {
          this.buses.set(buses.filter(validGeographicPoint));
          this.vehicleState.set('available');
          this.vehicleMessage.set('');
        }),
    );
  }
  retry() {
    const id = this.currentId;
    this.currentId = null;
    this.load(id, this.pollVehicles);
  }
  private errorMessage(action: string, error: unknown) {
    return error instanceof HttpErrorResponse
      ? `Não foi possível ${action} (HTTP ${error.status}).`
      : `Não foi possível validar os dados para ${action}.`;
  }
}
