import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  exhaustMap,
  from,
  interval,
  map,
  mergeMap,
  of,
  startWith,
  Subscription,
  toArray,
} from 'rxjs';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import {
  InvalidPositionsEnvelopeError,
  RealtimeService,
} from '../../core/services/real-time.service';
import { validGeographicPoint } from './nearby-vehicles';

export function eligibleHomeLineIds(lines: readonly BusLine[]): number[] {
  return [
    ...new Set(
      lines
        .map((line) => line.database_id)
        .filter((id): id is number => id != null && Number.isSafeInteger(id) && id > 0),
    ),
  ]
    .slice(0, 3)
    .sort((a, b) => a - b);
}

/** Bounded line fleet, not a citywide or regional vehicle endpoint. */
@Injectable()
export class HomeAvailableVehicles {
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private key = '';
  readonly ids = signal<number[]>([]);
  readonly positions = signal<ReadonlyMap<number, RealTimeBus[]>>(new Map());
  readonly errors = signal<ReadonlyMap<number, string>>(new Map());
  readonly loading = signal(false);
  readonly buses = computed(() => {
    const unique = new Map<string, RealTimeBus>();
    for (const buses of this.positions().values())
      for (const bus of buses) {
        const previous = unique.get(bus.prefix);
        if (
          !previous ||
          (Date.parse(bus.observed_at ?? '') || 0) >= (Date.parse(previous.observed_at ?? '') || 0)
        )
          unique.set(bus.prefix, bus);
      }
    return [...unique.values()];
  });

  load(lines: readonly BusLine[]) {
    const ids = eligibleHomeLineIds(lines);
    const key = ids.join(',');
    if (key === this.key) return;
    this.key = key;
    this.request?.unsubscribe();
    this.ids.set(ids);
    this.positions.update(
      (positions) => new Map([...positions].filter(([id]) => ids.includes(id))),
    );
    this.errors.set(new Map());
    this.loading.set(ids.length > 0);
    if (!ids.length) return;
    this.request = interval(10000)
      .pipe(
        startWith(0),
        // One shared clock; at most two HTTP requests and one cycle in flight.
        exhaustMap(() =>
          from(ids).pipe(
            mergeMap(
              (id) =>
                this.realtime.getBuses(id, { strict: true }).pipe(
                  map((buses) => ({
                    id,
                    buses: buses.filter((bus) => bus.prefix.trim() && validGeographicPoint(bus)),
                    error: '',
                  })),
                  catchError((error: unknown) =>
                    of({
                      id,
                      buses: error instanceof InvalidPositionsEnvelopeError ? null : [],
                      error:
                        error instanceof HttpErrorResponse
                          ? `HTTP ${error.status}`
                          : 'invalid_position_contract',
                    }),
                  ),
                ),
              2,
            ),
            toArray(),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((results) => {
        this.positions.update(
          (previous) =>
            new Map(results.map(({ id, buses }) => [id, buses ?? previous.get(id) ?? []])),
        );
        this.errors.set(
          new Map(
            results.filter((result) => result.error).map((result) => [result.id, result.error]),
          ),
        );
        this.loading.set(false);
      });
  }
}
