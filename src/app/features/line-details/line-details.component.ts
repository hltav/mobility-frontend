import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  untracked,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, ActivatedRoute } from '@angular/router';
import { EMPTY, Subscription, catchError, finalize, interval, of, switchMap } from 'rxjs';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { LineStop } from '../../core/schemas/bus-line-service.schema';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { ThemeService } from '../../core/services/theme.service';
import { RealtimeService } from '../../core/services/real-time.service';
import { MapComponent, MapPoint } from '../../shared/components/map/map.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ToastService } from '../../shared/services/toast.service';
import { VehicleTelemetryComponent } from './vehicle-telemetry.component';
import { displayStopDistance } from './journey-stop-presentation';
import { JourneyStopsComponent } from './journey-stops.component';
import { StopGpsFix } from './journey-stop-reference';
import { LineJourneyPatterns } from './line-journey-patterns';
import {
  LineStopProgress,
  selectedStopProgress,
  stopProgressPresentation,
} from './line-stop-progress';

@Component({
  selector: 'app-line-details',
  standalone: true,
  imports: [MapComponent, IconComponent, JourneyStopsComponent, VehicleTelemetryComponent],
  providers: [LineJourneyPatterns, LineStopProgress],
  templateUrl: './line-details.component.html',
  styleUrls: ['./line-details.css', './line-details-light.css'],
})
export class LineDetailsComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly busLinesService = inject(BusLinesService);
  private readonly realtimeService = inject(RealtimeService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly mapCard = viewChild<ElementRef<HTMLElement>>('mapCard');
  private pollingSubscription?: Subscription;
  private lineSubscription?: Subscription;
  private initialBusesSubscription?: Subscription;
  private lineRevision = 0;
  private busesRevision = 0;

  readonly theme = inject(ThemeService);
  readonly line = signal<BusLine | null>(null);
  readonly journeys = inject(LineJourneyPatterns);
  readonly stopProgress = inject(LineStopProgress);
  readonly previewPattern = this.journeys.selected;
  readonly gtfsPreviewActive = computed(() => true);
  readonly previewStopCount = computed(() => this.previewPattern()?.stops.length ?? 0);
  private readonly loadedLineId = signal<number | null>(null);
  readonly popupLine = computed(() => {
    const line = this.line();
    const id = this.loadedLineId();
    if (!line || id === null || !Number.isInteger(id) || id <= 0) return null;
    if (line.database_id != null && line.database_id !== id) return null;
    // The successful /lines/{id} request identifies the line even if its DTO omits id.
    return { ...line, database_id: id };
  });
  readonly buses = signal<RealTimeBus[]>([]);
  readonly selectedBusPrefix = signal<string | null>(null);
  readonly selectedBus = computed(
    () => this.validBuses().find((bus) => bus.prefix === this.selectedBusPrefix()) ?? null,
  );
  readonly userLocation = signal<MapPoint | null>(null);
  readonly stopGpsFix = signal<StopGpsFix | null>(null);
  readonly routePoints = signal<MapPoint[]>([]);
  readonly stopsOutbound = signal<LineStop[]>([]);
  readonly stopsInbound = signal<LineStop[]>([]);
  readonly currentDirection = signal<1 | 2>(1);
  readonly selectedStop = signal<LineStop | null>(null);
  readonly isLoading = signal(true);
  readonly isLoadingBuses = signal(true);
  readonly isLoadingStops = signal(true);
  readonly lineError = signal('');
  readonly busesError = signal(false);
  readonly stopsError = signal(false);
  readonly favoritesReady = signal(false);
  readonly favoriteBusy = signal(false);
  readonly infoOpen = signal(false);
  readonly mapExpanded = signal(false);
  private readonly referenceTime = signal(Date.now());
  readonly lastUpdated = signal<Date | null>(null);
  readonly currentStops = computed(() =>
    this.currentDirection() === 1 ? this.stopsOutbound() : this.stopsInbound(),
  );
  readonly validBuses = computed(() =>
    this.buses().filter(
      (bus) =>
        Number.isFinite(bus.lat) &&
        Number.isFinite(bus.lng) &&
        bus.lat >= -90 &&
        bus.lat <= 90 &&
        bus.lng >= -180 &&
        bus.lng <= 180 &&
        bus.lat !== 0 &&
        bus.lng !== 0,
    ),
  );
  readonly lastQueryLabel = computed(
    () =>
      this.lastUpdated()?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) ??
      'Pendente',
  );

  readonly headerUpdateLabel = computed(() => {
    if (this.busesError()) return 'Atualização indisponível';
    if (this.isLoadingBuses()) return 'Consultando posições…';
    const updated = this.lastUpdated();
    return updated && Number.isFinite(updated.getTime())
      ? `Última consulta ${this.lastQueryLabel()}`
      : 'Atualização indisponível';
  });

  readonly selectedProgress = computed(() =>
    selectedStopProgress(
      this.stopProgress.vehicles(),
      this.popupLine()?.database_id ?? null,
      this.selectedBus()?.prefix ?? null,
      this.previewPattern(),
    ),
  );
  readonly progressPresentation = computed(() =>
    stopProgressPresentation(this.selectedProgress(), this.previewPattern(), this.referenceTime()),
  );

  readonly telemetryDistance = computed(() =>
    this.progressPresentation().distance
      ? displayStopDistance(this.selectedProgress()?.remaining_distance_m)
      : null,
  );

  readonly popupProgress = computed(() => {
    const row = this.selectedProgress();
    const pattern = this.previewPattern();
    const lineId = this.popupLine()?.database_id;
    if (!row || !pattern || lineId == null || !row.vehicle_prefix) return null;
    return {
      lineId,
      vehiclePrefix: row.vehicle_prefix,
      feedVersionId: pattern.feed_version_id,
      patternId: pattern.pattern_id,
      label: this.progressPresentation().label,
      distance: this.progressPresentation().distance,
      direction: this.progressPresentation().direction,
    };
  });

  constructor() {
    effect(() => {
      const lineId = this.popupLine()?.database_id;
      const pattern = this.previewPattern();
      const selected = this.selectedBus();
      const source = this.journeys.source();
      const refresh = this.lastUpdated()?.getTime() ?? 0;
      untracked(() =>
        this.stopProgress.load(
          lineId != null && pattern && selected ? { lineId, pattern, source } : null,
          refresh,
        ),
      );
    });
  }

  ngOnInit() {
    (this.route.paramMap ?? of(this.route.snapshot.paramMap))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = Number(params.get('id'));
        this.pollingSubscription?.unsubscribe();
        this.selectedBusPrefix.set(null);
        if (!Number.isSafeInteger(id) || id <= 0) {
          this.lineError.set('Linha não encontrada.');
          this.isLoading.set(false);
          return;
        }
        this.line.set(null);
        this.buses.set([]);
        this.loadLineDetails(id);
        this.journeys.load(id);
        this.startPolling(id);
      });
  }

  ngOnDestroy() {
    ++this.lineRevision;
    ++this.busesRevision;
    this.pollingSubscription?.unsubscribe();
    this.lineSubscription?.unsubscribe();
    this.initialBusesSubscription?.unsubscribe();
  }

  loadLineDetails(id: number) {
    const revision = ++this.lineRevision;
    this.lineSubscription?.unsubscribe();
    this.loadedLineId.set(null);
    this.isLoading.set(true);
    this.lineError.set('');
    this.lineSubscription = this.busLinesService
      .getById(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (line) => {
          if (revision !== this.lineRevision) return;
          this.loadedLineId.set(id);
          this.line.set(line);
          this.loadFavoriteStatus(line);
        },
        error: () => this.lineError.set('Não foi possível carregar os detalhes desta linha.'),
      });
  }

  loadFavoriteStatus(line: BusLine) {
    const revision = this.lineRevision;
    this.favoritesService
      .getFavorites()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (favorites) => {
          if (revision !== this.lineRevision) return;
          this.line.set({
            ...line,
            isFavorite: favorites.some(
              (favorite) => (favorite.database_id ?? favorite.id) === (line.database_id ?? line.id),
            ),
          });
          this.favoritesReady.set(true);
        },
        error: () => this.favoritesReady.set(false),
      });
  }

  startPolling(lineId: number) {
    this.pollingSubscription?.unsubscribe();
    this.loadBuses(lineId);
    this.pollingSubscription = interval(10000)
      .pipe(
        switchMap(() =>
          this.realtimeService.getBuses(lineId).pipe(
            catchError(() => {
              this.busesError.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((buses) => this.updateBuses(buses));
  }

  loadBuses(lineId: number) {
    const revision = ++this.busesRevision;
    this.initialBusesSubscription?.unsubscribe();
    this.isLoadingBuses.set(true);
    this.initialBusesSubscription = this.realtimeService
      .getBuses(lineId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoadingBuses.set(false)),
      )
      .subscribe({
        next: (buses) => {
          if (revision === this.busesRevision) this.updateBuses(buses);
        },
        error: () => this.busesError.set(true),
      });
  }

  private updateBuses(buses: RealTimeBus[]) {
    this.buses.set(buses);
    if (!this.selectedBus()) this.selectedBusPrefix.set(null);
    this.referenceTime.set(Date.now());
    this.lastUpdated.set(new Date(this.referenceTime()));
    this.busesError.set(false);
    this.isLoadingBuses.set(false);
  }

  selectBus(prefix: string | null) {
    if (prefix !== null && !this.validBuses().some((bus) => bus.prefix === prefix)) return;
    this.selectedBusPrefix.set(prefix);
  }

  toggleBus(prefix: string) {
    this.selectBus(this.selectedBusPrefix() === prefix ? null : prefix);
  }

  vehicleState(bus: RealTimeBus) {
    if (bus.speed_kmh != null) return bus.speed_kmh > 0 ? 'Em movimento' : 'Parado';
    // The legacy schema defaults absent status to moving; do not present that as telemetry.
    return bus.status === 'stopped' ? 'Parado' : 'Localizado';
  }

  requestUserLocation() {
    if (!navigator.geolocation) {
      this.toast.show('Localização indisponível neste navegador.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (this.destroyRef.destroyed) return;
        this.userLocation.set({ lat: position.coords.latitude, lng: position.coords.longitude });
        this.stopGpsFix.set({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        });
      },
      () => {
        if (!this.destroyRef.destroyed)
          this.toast.show('Não foi possível obter sua localização.', 'info');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  toggleFavorite() {
    const line = this.line();
    if (!line || !this.favoritesReady() || this.favoriteBusy()) return;
    if (line.isFavorite) {
      void this.router.navigate(['/favorites']);
      return;
    }
    this.favoriteBusy.set(true);
    const request = this.favoritesService.addFavorite(line);
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.favoriteBusy.set(false)),
      )
      .subscribe({
        next: () =>
          this.line.update((current) =>
            current ? { ...current, isFavorite: !line.isFavorite } : current,
          ),
        error: () => this.toast.show('Não foi possível atualizar o favorito.', 'error'),
      });
  }

  openMap(dialog: HTMLDialogElement) {
    this.mapExpanded.set(true);
    dialog.showModal();
  }
  focusStop(stop: LineStop) {
    this.selectedStop.set(stop);
    const reduceMotion = this.document.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    this.mapCard()?.nativeElement.scrollIntoView({
      block: 'center',
      behavior: reduceMotion ? 'instant' : 'smooth',
    });
  }
  stopMapUrl(stop: LineStop) {
    return `https://www.openstreetmap.org/?mlat=${stop.lat}&mlon=${stop.lng}#map=18/${stop.lat}/${stop.lng}`;
  }
  relativeTime(value: string) {
    const seconds = Math.max(0, Math.floor((this.referenceTime() - Date.parse(value)) / 1000));
    if (!Number.isFinite(seconds)) return 'Horário indisponível';
    return seconds < 60
      ? `há ${seconds}s`
      : seconds < 3600
        ? `há ${Math.floor(seconds / 60)}min`
        : `há ${Math.floor(seconds / 3600)}h`;
  }
  goBack() {
    void this.router.navigate(['/search']);
  }
}
