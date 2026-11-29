import { Component, computed, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { LineCardComponent } from '../../shared/components/line-card/line-card.component';
import { ThemeService } from '../../core/services/theme.service';
import { LineCardPresentation } from '../../shared/components/line-card/line-card-presentation';
import { ToastService } from '../../shared/services/toast.service';
import { MapComponent, MapPoint } from '../../shared/components/map/map.component';
import { HomeLineMap } from './home-line-map';
import { HomeAvailableVehicles } from './home-available-vehicles';
import {
  BrowserLocationFix,
  browserLocationFix,
  NearbyRadiusMeters,
  RegionalVehicleSnapshot,
  vehiclesWithinRadius,
} from './nearby-vehicles';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, LineCardComponent, MapComponent],
  providers: [HomeLineMap, HomeAvailableVehicles],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly busLines = inject(BusLinesService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly theme = inject(ThemeService);
  readonly lineMap = inject(HomeLineMap);
  readonly availableVehicles = inject(HomeAvailableVehicles);
  readonly linePresentations = signal<ReadonlyMap<number, LineCardPresentation>>(new Map());
  readonly themeButtonLabel = computed(
    () =>
      `Tema atual: ${this.theme.theme() === 'system' ? 'sistema, ' : ''}${this.theme.isDark() ? 'escuro' : 'claro'}. Ativar tema ${this.theme.isDark() ? 'claro' : 'escuro'}.`,
  );
  toggleHomeTheme() {
    this.theme.set(this.theme.isDark() ? 'light' : 'dark');
  }
  setSystemTheme(event: Event) {
    if (event.target instanceof HTMLInputElement)
      this.theme.set(event.target.checked ? 'system' : this.theme.isDark() ? 'dark' : 'light');
  }
  readonly homeMapHeight = 220;
  readonly profilePath = '/profile';
  readonly favoritesPath = '/favorites';
  readonly searchPath = '/search';
  readonly mapPath = '/map';
  private linesRequest?: Subscription;
  readonly lines = signal<BusLine[]>([]);
  readonly loading = signal(true);
  readonly locating = signal(false);
  readonly error = signal('');
  readonly locationMessage = signal('');
  readonly nearby = signal(false);
  readonly favoritesOnly = signal(false);
  readonly favoriteLines = signal<BusLine[]>([]);
  readonly mapOrigin = signal<{ address: string; point: MapPoint } | null>(null);
  // A new queried region initializes only Home's map; other map consumers are untouched.
  readonly mapRegions = computed(() => [this.mapOrigin()]);
  readonly gpsFix = signal<BrowserLocationFix | null>(null);
  readonly mapUserPoint = signal<MapPoint | null>(null);
  readonly vehicleRadius = signal<NearbyRadiusMeters>(1000);
  readonly regionalVehicles = signal<RegionalVehicleSnapshot>({ status: 'unavailable' });
  readonly nearbyVehicles = computed(() => {
    const fix = this.gpsFix();
    const snapshot = this.regionalVehicles();
    return fix && snapshot.status === 'available'
      ? vehiclesWithinRadius(snapshot.vehicles, fix.point, this.vehicleRadius())
      : [];
  });
  readonly favoritesReady = signal(false);
  readonly favoritesFailed = signal(false);
  readonly pendingFavorite = signal<number | null>(null);
  readonly favoriteIds = signal(new Set<number>());
  readonly filterTerm = signal('');
  readonly lineFilterOpen = signal(false);
  readonly visibleLines = computed(() => {
    const term = this.filterTerm().trim().toLocaleLowerCase('pt-BR');
    const unique = new Map(this.lines().map((line) => [this.lineKey(line), line]));
    return [...unique.values()]
      .filter((line) =>
        `${line.code} ${line.name} ${line.origin} ${line.destination}`
          .toLocaleLowerCase('pt-BR')
          .includes(term),
      )
      .sort((a, b) => Number(this.isFavorite(b)) - Number(this.isFavorite(a)));
  });
  // The feed may grow; the existing map fleet remains bounded to three lines.
  readonly mapLines = computed(() => this.visibleLines().slice(0, 3));
  readonly selectedMapLineId = signal<number | null>(null);
  readonly mapPopupLines = computed(() => {
    const contexts = new Map<string, BusLine>();
    const ambiguous = new Set<string>();
    for (const line of this.mapLines()) {
      if (line.database_id == null) continue;
      for (const bus of this.availableVehicles.positions().get(line.database_id) ?? []) {
        if (ambiguous.has(bus.prefix)) continue;
        const previous = contexts.get(bus.prefix);
        if (previous && previous.database_id !== line.database_id) {
          contexts.delete(bus.prefix);
          ambiguous.add(bus.prefix);
        } else contexts.set(bus.prefix, line);
      }
    }
    return contexts;
  });
  readonly mapLineFilterId = computed(() =>
    this.mapLines().some((line) => line.database_id === this.selectedMapLineId())
      ? this.selectedMapLineId()
      : null,
  );
  readonly selectedMapLine = computed(() => {
    if (this.loading() || this.error()) return null;
    const candidates = this.mapLines().filter(
      (line) =>
        line.database_id != null && Number.isSafeInteger(line.database_id) && line.database_id > 0,
    );
    return (
      candidates.find((line) => line.database_id === this.selectedMapLineId()) ??
      candidates[0] ??
      null
    );
  });
  readonly mapBuses = computed(() => {
    const selectedId = this.mapLineFilterId();
    const buses =
      selectedId === null
        ? this.availableVehicles.buses()
        : (this.availableVehicles.positions().get(selectedId) ?? []);
    const fix = this.gpsFix();
    return this.availableVehicles.ids().length
      ? fix
        ? vehiclesWithinRadius(buses, fix.point, this.vehicleRadius())
        : buses
      : this.nearbyVehicles();
  });
  readonly initials =
    this.auth
      .getUser()
      ?.name?.trim()
      .split(/\s+/)
      .map((part: string) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'M';
  fromTerm = '';
  toTerm = '';
  readonly firstName = this.readFirstName();

  constructor() {
    effect(() => this.lineMap.load(this.selectedMapLine()?.database_id ?? null, false));
    effect(() =>
      this.availableVehicles.load(this.loading() || this.error() ? [] : this.mapLines()),
    );
  }

  ngOnInit() {
    this.loadLines();
    this.loadFavorites();
  }

  loadLines() {
    this.linesRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.nearby.set(false);
    this.favoritesOnly.set(false);
    if (!this.gpsFix()) this.mapOrigin.set(null);
    this.linesRequest = this.busLines
      .getAll({ per_page: 30 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (lines) => this.lines.set(lines),
        error: () => {
          this.lines.set([]);
          this.error.set('Não foi possível carregar as linhas. Tente novamente.');
        },
      });
  }

  findStops() {
    void this.router.navigate(['/stops'], {
      queryParams: { address: this.fromTerm.trim() || null },
    });
  }

  search() {
    void this.router.navigate([this.searchPath], {
      queryParams: { from: this.fromTerm.trim() || null, to: this.toTerm.trim() || null },
    });
  }

  loadNearby() {
    if (this.fromTerm.trim().length < 4) {
      this.locationMessage.set('Informe um endereço de origem ou use sua localização.');
      return;
    }
    this.linesRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.nearby.set(true);
    this.favoritesOnly.set(false);
    if (!this.gpsFix()) this.mapOrigin.set(null);
    this.linesRequest = this.busLines
      .findNearby(this.fromTerm.trim())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.nearby.set(true);
          this.lines.set(result.lines);
          const origin = result.origin;
          if (
            !this.gpsFix() &&
            origin &&
            Number.isFinite(origin.lat) &&
            Number.isFinite(origin.lng) &&
            Math.abs(origin.lat) <= 90 &&
            Math.abs(origin.lng) <= 180
          ) {
            this.mapOrigin.set({
              address: origin.address,
              point: { lat: origin.lat, lng: origin.lng },
            });
          }
          if (!result.origin) this.error.set('Não foi possível localizar esse endereço.');
        },
        error: () => {
          this.lines.set([]);
          this.error.set('A consulta de linhas próximas está indisponível.');
        },
      });
  }

  useCurrentLocation() {
    if (this.locating()) return;
    this.locationMessage.set('');
    if (!navigator.geolocation) {
      this.locationMessage.set(
        'Seu navegador não oferece localização. Informe o endereço de origem.',
      );
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (this.destroyRef.destroyed) return;
        const fix = browserLocationFix(position.coords);
        if (!fix) {
          this.locating.set(false);
          this.locationMessage.set(
            'O GPS retornou coordenadas ou precisão inválidas. Tente novamente ou informe a origem.',
          );
          return;
        }
        this.gpsFix.set(fix);
        this.mapOrigin.set({ address: 'Sua localização aproximada', point: fix.point });
        this.mapUserPoint.set(fix.point);
        this.busLines
          .reverseGeocode(position.coords.latitude, position.coords.longitude)
          .pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.locating.set(false)),
          )
          .subscribe({
            next: (address) => {
              this.fromTerm = address;
              this.loadNearby();
            },
            error: () =>
              this.locationMessage.set(
                'Não foi possível identificar seu endereço. Digite a origem para continuar.',
              ),
          });
      },
      (error) => {
        if (this.destroyRef.destroyed) return;
        this.locating.set(false);
        this.locationMessage.set(
          error.code === 1
            ? 'Localização não autorizada. Você pode informar o endereço de origem.'
            : 'Não foi possível obter sua localização. Informe o endereço de origem.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  recenterLocation() {
    const fix = this.gpsFix();
    if (fix) this.mapUserPoint.set({ ...fix.point });
    else this.useCurrentLocation();
  }

  loadFavorites() {
    this.favoritesReady.set(false);
    this.favoritesFailed.set(false);
    this.favoritesService
      .getFavorites()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lines) => {
          this.favoriteLines.set(lines);
          this.favoriteIds.set(new Set(lines.map((line) => line.database_id ?? line.id)));
          this.favoritesReady.set(true);
        },
        error: () => this.favoritesFailed.set(true),
      });
  }

  showFavoritesOnMap() {
    if (!this.favoritesReady()) return;
    this.linesRequest?.unsubscribe();
    this.nearby.set(false);
    this.favoritesOnly.set(true);
    this.error.set('');
    this.loading.set(false);
    this.lines.set(this.favoriteLines());
  }

  lineKey(line: BusLine): string {
    return line.database_id != null
      ? `db:${line.database_id}`
      : line.sptrans_id != null
        ? `sp:${line.sptrans_id}`
        : `view:${line.id}`;
  }

  cardLine(line: BusLine): BusLine {
    const pattern = this.lineMap.pattern();
    if (!pattern || line.database_id !== this.selectedMapLine()?.database_id) return line;
    return {
      ...line,
      origin: pattern.origin?.name ?? line.origin,
      destination: pattern.destination?.name ?? pattern.headsign ?? line.destination,
    };
  }

  isFavorite(line: BusLine) {
    return this.favoriteIds().has(line.database_id ?? line.id);
  }

  toggleFavorite(line: BusLine) {
    if (!this.favoritesReady() || this.pendingFavorite() !== null) return;
    if (this.isFavorite(line)) {
      void this.router.navigate(['/favorites']);
      return;
    }
    this.pendingFavorite.set(line.id);
    this.favoritesService
      .addFavorite(line)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.pendingFavorite.set(null)),
      )
      .subscribe({
        next: () => {
          this.favoriteIds.update((ids) => new Set(ids).add(line.database_id ?? line.id));
          this.favoriteLines.update((lines) =>
            lines.some((saved) => saved.id === line.id) ? lines : [...lines, line],
          );
          this.toast.show(`Linha ${line.code} adicionada aos favoritos`, 'success');
        },
        error: () => this.toast.show('Não foi possível adicionar a linha aos favoritos', 'error'),
      });
  }

  lineNameIncludesRoute(line: BusLine): boolean {
    const normalize = (value: string) =>
      value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLocaleLowerCase('pt-BR')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    const name = ` ${normalize(line.name)} `;
    const origin = normalize(line.origin);
    const destination = normalize(line.destination);
    const originStart = name.indexOf(` ${origin} `);
    const destinationStart = name.indexOf(` ${destination} `);
    return (
      !!origin &&
      !!destination &&
      origin !== destination &&
      originStart >= 0 &&
      destinationStart >= 0 &&
      (originStart + origin.length <= destinationStart ||
        destinationStart + destination.length <= originStart)
    );
  }

  viewDetails(line: BusLine) {
    if (line.database_id != null) void this.router.navigate(['/lines', line.database_id]);
    else
      this.toast.show(
        'Os detalhes desta linha ainda não estão disponíveis no cadastro local.',
        'info',
      );
  }

  private readFirstName(): string {
    try {
      const name: unknown = this.auth.getUser()?.name;
      return typeof name === 'string' ? name.trim().split(/\s+/)[0] : '';
    } catch {
      return '';
    }
  }
}
