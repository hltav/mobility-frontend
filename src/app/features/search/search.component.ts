import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  catchError,
  debounceTime,
  finalize,
  forkJoin,
  map,
  Observable,
  of,
  Subject,
  Subscription,
} from 'rxjs';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { NearbyLine } from '../../core/schemas/nearby-response.schema';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { LineCardComponent } from '../../shared/components/line-card/line-card.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ToastService } from '../../shared/services/toast.service';

interface AddressSearch {
  from: string;
  to: string;
}

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [CommonModule, FormsModule, LineCardComponent, PageHeaderComponent, IconComponent],
  templateUrl: './search.component.html',
  styleUrl: './search.css',
})
export class SearchComponent implements OnInit {
  private busLinesService = inject(BusLinesService);
  private favoritesService = inject(FavoritesService);
  private toastService = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);

  private readonly destroyRef = inject(DestroyRef);
  private readonly queryChanges = new Subject<void>();
  private listRequest?: Subscription;
  private addressSearch: AddressSearch | null = null;
  readonly query = signal('');
  readonly direction = signal<0 | 1 | 2>(0);
  readonly onlyFavorites = signal(false);
  readonly filtersOpen = signal(false);
  readonly searchError = signal('');
  readonly editingAddress = signal(false);
  readonly partialResults = signal(false);
  readonly hasDirectionData = computed(() =>
    this.allLines().some((line) => line.direction === 1 || line.direction === 2),
  );

  allLines = signal<(BusLine | NearbyLine)[]>([]);
  fromTerm = '';
  toTerm = '';
  isLoading = signal(false);
  isLocating = signal(false);
  favorites = signal<Set<number>>(new Set());
  readonly favoritesReady = signal(false);
  readonly favoritesFailed = signal(false);
  readonly pendingFavorite = signal<number | null>(null);

  filteredLines = computed(() => {
    const lines = this.uniqueLines(this.allLines());
    const term = this.normalizeText(this.query());
    return lines.filter(
      (line) =>
        (!term || this.lineMatchesTerm(line, term)) &&
        (this.direction() === 0 || line.direction === this.direction()) &&
        (!this.onlyFavorites() || line.isFavorite),
    );
  });

  onQueryChange(value: string) {
    const changed = value.trim() !== this.query().trim();
    this.query.set(value);
    if (changed && !this.addressSearch && !this.editingAddress()) this.queryChanges.next();
  }

  ngOnInit() {
    this.queryChanges.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.addressSearch && !this.editingAddress()) this.loadLines();
    });
    this.fromTerm = this.route.snapshot.queryParamMap.get('from') ?? '';
    this.toTerm = this.route.snapshot.queryParamMap.get('to') ?? '';
    this.filtersOpen.set(!!(this.fromTerm || this.toTerm));
    if (this.fromTerm.trim().length >= 4) this.searchByCurrentTerms();
    else this.loadLines();
    this.loadFavorites();
  }

  // Geolocalização via browser → reverse geocoding no backend
  useCurrentLocation() {
    if (!navigator.geolocation) {
      this.toastService.show('Geolocalização não suportada pelo navegador', 'error');
      return;
    }

    this.isLocating.set(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;

        this.busLinesService.reverseGeocode(latitude, longitude).subscribe({
          next: (address) => {
            this.fromTerm = address;
            this.cdr.detectChanges();
            this.isLocating.set(false);
            this.searchByCurrentTerms();
          },
          error: () => {
            this.fromTerm = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
            this.cdr.detectChanges();
            this.isLocating.set(false);
            this.searchByCurrentTerms();
          },
        });
      },
      () => {
        this.toastService.show('Erro ao obter localização', 'error');
        this.isLocating.set(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  onToInput(value: string) {
    this.toTerm = value;
    if (this.toTerm.trim().length === 0 && this.fromTerm.trim().length > 3) {
      this.confirmAddressSearch();
    } else {
      this.invalidateAddressResults();
    }
  }

  onFromInput(value: string) {
    this.fromTerm = value;
    if (this.fromTerm.trim().length === 0) {
      this.loadLines();
    } else {
      this.invalidateAddressResults();
    }
  }

  private currentAddressTerms(): AddressSearch {
    const to = this.toTerm.trim();
    return { from: this.fromTerm.trim(), to: to.length >= 4 ? to : '' };
  }

  private matchesAddressSearch({ from, to }: AddressSearch) {
    const active = this.addressSearch;
    return active !== null && active.from === from && active.to === to;
  }

  private invalidateAddressResults() {
    const search = this.currentAddressTerms();
    if (this.editingAddress()) return;
    if (!this.addressSearch && search.from.length < 4) return;
    if (this.matchesAddressSearch(search)) return;

    this.listRequest?.unsubscribe();
    this.addressSearch = null;
    this.isLoading.set(false);
    this.editingAddress.set(true);
    this.searchError.set('');
    this.partialResults.set(false);
    this.allLines.set([]);
  }

  confirmAddressSearch() {
    const search = this.currentAddressTerms();
    if (!this.matchesAddressSearch(search)) this.searchByCurrentTerms(search);
  }

  private searchByCurrentTerms(search = this.currentAddressTerms()) {
    if (search.from.length >= 4) this.loadAddressSearch(search);
  }

  retrySearch() {
    if (this.isLoading()) return;
    if (this.addressSearch) this.loadAddressSearch(this.addressSearch);
    else this.loadLines();
  }

  private startSearch(addressSearch: AddressSearch | null) {
    this.listRequest?.unsubscribe();
    this.addressSearch = addressSearch;
    this.isLoading.set(true);
    this.editingAddress.set(false);
    this.searchError.set('');
    this.partialResults.set(false);
    if (addressSearch) this.allLines.set([]);
  }

  private loadAddressSearch(search: AddressSearch) {
    this.startSearch(search);
    if (search.to) this.searchRoute(search.from, search.to);
    else this.searchNearby(search.from);
  }

  private observeRouteSource<T>(source: Observable<T>) {
    return source.pipe(catchError(() => of(null)));
  }

  private searchRoute(fromAddress: string, toAddress: string) {
    this.listRequest = forkJoin({
      tripLines: this.observeRouteSource(
        this.busLinesService.findTripLines(fromAddress, toAddress),
      ),
      originNearby: this.observeRouteSource(
        this.busLinesService.findNearby(fromAddress, 2).pipe(map(({ lines }) => lines)),
      ),
      destinationNearby: this.observeRouteSource(
        this.busLinesService.findNearby(toAddress, 2).pipe(map(({ lines }) => lines)),
      ),
      originText:
        fromAddress.length <= 100
          ? this.observeRouteSource(
              this.busLinesService.getAll({ term: fromAddress, per_page: 100 }),
            )
          : of(undefined),
      destinationText:
        toAddress.length <= 100
          ? this.observeRouteSource(this.busLinesService.getAll({ term: toAddress, per_page: 100 }))
          : of(undefined),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe((results) => {
        // undefined identifica fonte dispensada. null identifica falha da consulta.
        const requestedSources = Object.values(results).filter((result) => result !== undefined);
        const failedSources = requestedSources.filter((result) => result === null).length;
        if (failedSources === requestedSources.length) {
          this.searchError.set('Não foi possível consultar as linhas para este trajeto.');
          return;
        }

        const { tripLines, originNearby, destinationNearby, originText, destinationText } = results;
        if (failedSources > 0) {
          this.partialResults.set(true);
          const matchingLines = this.findMatchingLines(
            [...(originNearby ?? []), ...(originText ?? [])],
            [...(destinationNearby ?? []), ...(destinationText ?? [])],
          );
          this.showLines([...(tripLines ?? []), ...matchingLines]);
          return;
        }

        const matchingLines = this.findMatchingLines(
          originText?.length ? originText : (originNearby ?? []),
          destinationText?.length ? destinationText : (destinationNearby ?? []),
        );
        const hasTextRoute = Boolean(originText?.length || destinationText?.length);
        this.showLines(
          matchingLines.length > 0 || hasTextRoute ? matchingLines : (tripLines ?? []),
        );
      });
  }

  private findMatchingLines(originCandidates: BusLine[], destinationCandidates: BusLine[]) {
    const destinationSignatures = new Set(
      destinationCandidates.map((line) => this.lineSignature(line)),
    );

    return this.uniqueLines(
      originCandidates.filter((line) => destinationSignatures.has(this.lineSignature(line))),
    );
  }

  private uniqueLines<T extends BusLine>(lines: T[]) {
    const linesBySignature = new Map<string, BusLine>();

    for (const line of lines) {
      linesBySignature.set(this.lineSignature(line), line);
    }

    return [...linesBySignature.values()] as T[];
  }

  private lineSignature(line: BusLine) {
    return [line.code, line.origin, line.destination]
      .map((value) => this.normalizeText(value))
      .join('|');
  }

  private lineMatchesTerm(line: BusLine, normalizedTerm: string) {
    return [line.code, line.name, line.origin, line.destination].some((value) =>
      this.normalizeText(value).includes(normalizedTerm),
    );
  }

  private normalizeText(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  // Busca por proximidade via backend (Nominatim + Haversine)
  private searchNearby(address: string) {
    this.listRequest = this.busLinesService
      .findNearby(address)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (result) => {
          if (!result.origin) {
            this.searchError.set('Endereço não encontrado. Tente ser mais específico.');
            return;
          }
          this.showLines(result.lines);
        },
        error: (error: unknown) => {
          this.searchError.set(
            error instanceof HttpErrorResponse && error.status === 404
              ? 'Endereço não encontrado. Tente ser mais específico.'
              : 'Não foi possível consultar as linhas próximas a este endereço.',
          );
        },
      });
  }

  private showLines(lines: BusLine[]) {
    this.allLines.set(
      this.uniqueLines(lines).map((line) => ({
        ...line,
        isFavorite: this.favorites().has(line.database_id ?? line.id),
      })),
    );
  }

  loadLines() {
    this.startSearch(null);
    const term = this.query().trim();
    this.listRequest = this.busLinesService
      .getAll(term ? { term, per_page: 50 } : { per_page: 50 })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: (lines) => this.showLines(lines),
        error: () => {
          this.allLines.set([]);
          this.searchError.set('Não foi possível carregar as linhas. Tente novamente.');
        },
      });
  }

  private readonly savedFavoriteIds = new Map<number, number>();

  loadFavorites() {
    this.favoritesReady.set(false);
    this.favoritesFailed.set(false);
    this.favoritesService.getFavorites().subscribe({
      next: (favorites) => {
        this.savedFavoriteIds.clear();
        for (const favorite of favorites)
          if (favorite.favorite_id != null)
            this.savedFavoriteIds.set(favorite.database_id ?? favorite.id, favorite.favorite_id);
        const favSet = new Set(favorites.map((f) => f.database_id ?? f.id));
        this.favorites.set(favSet);
        this.updateFavoritesStatus();
        this.favoritesReady.set(true);
      },
      error: () => this.favoritesFailed.set(true),
    });
  }

  updateFavoritesStatus() {
    const updatedLines = this.uniqueLines(this.allLines()).map((line) => ({
      ...line,
      isFavorite: this.favorites().has(line.database_id ?? line.id),
    }));
    this.allLines.set(updatedLines);
  }

  toggleFavorite(line: BusLine) {
    if (!this.favoritesReady() || this.pendingFavorite() !== null) return;
    if (line.isFavorite) {
      const favoriteId = this.savedFavoriteIds.get(line.database_id ?? line.id);
      if (favoriteId == null) {
        this.toastService.show('Atualize os favoritos para remover esta linha.', 'error');
        return;
      }
      this.pendingFavorite.set(line.id);
      this.favoritesService
        .removeFavorite(favoriteId)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.pendingFavorite.set(null)),
        )
        .subscribe({
          next: () => {
            this.savedFavoriteIds.delete(line.database_id ?? line.id);
            this.favorites.update((ids) => {
              const next = new Set(ids);
              next.delete(line.database_id ?? line.id);
              return next;
            });
            this.updateFavoritesStatus();
            this.toastService.show(`Linha ${line.code} removida dos favoritos`, 'success');
          },
          error: () => this.toastService.show('Erro ao remover favorito', 'error'),
        });
      return;
    }

    this.pendingFavorite.set(line.id);
    this.favoritesService
      .addFavorite(line)
      .pipe(finalize(() => this.pendingFavorite.set(null)))
      .subscribe({
        next: () => {
          this.favorites.update((set) => new Set(set).add(line.database_id ?? line.id));
          this.updateFavoritesStatus();
          this.toastService.show(`Linha ${line.code} adicionada aos favoritos`, 'success');
          this.loadFavorites();
        },
        error: () => this.toastService.show('Erro ao adicionar favorito', 'error'),
      });
  }

  viewDetails(line: BusLine) {
    if (line.database_id != null) void this.router.navigate(['/lines', line.database_id]);
    else
      this.toastService.show(
        'Os detalhes desta linha ainda não estão disponíveis no cadastro local.',
        'info',
      );
  }
}
