import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { NearbyResponse } from '../../core/schemas/nearby-response.schema';
import { SearchComponent } from './search.component';
import { ToastService } from '../../shared/services/toast.service';

// Integration boundary introduced by the Home; existing search logic stays in place.
describe('SearchComponent journey entry', () => {
  const busLines = {
    getAll: vi.fn(),
    findNearby: vi.fn(),
    findTripLines: vi.fn(),
    reverseGeocode: vi.fn(),
  };
  const favorites = { getFavorites: vi.fn(), addFavorite: vi.fn(), removeFavorite: vi.fn() };
  const line: BusLine = {
    id: 100,
    database_id: 7,
    sptrans_id: 100,
    code: '8000-10',
    name: 'Lapa',
    origin: 'Lapa',
    destination: 'Centro',
    buses: [],
    isFavorite: false,
  };
  const nearbyResult: NearbyResponse = {
    origin: { address: 'Origem de teste', lat: -23.55, lng: -46.63 },
    lines: [{ ...line, distance_km: 0.5 }],
  };
  beforeEach(() => {
    vi.clearAllMocks();
    favorites.getFavorites.mockReturnValue(of([]));
    favorites.addFavorite.mockReturnValue(of({}));
    favorites.removeFavorite.mockReturnValue(of({}));
    busLines.getAll.mockReturnValue(of([]));
    busLines.findNearby.mockReturnValue(of({ origin: null, lines: [] }));
    busLines.findTripLines.mockReturnValue(of([]));
    busLines.reverseGeocode.mockReturnValue(of('Origem de teste'));
  });
  function render(params: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [SearchComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
        },
        { provide: BusLinesService, useValue: busLines },
        { provide: FavoritesService, useValue: favorites },
      ],
    });
    const fixture = TestBed.createComponent(SearchComponent);
    fixture.detectChanges();
    return fixture;
  }
  it('preserves the existing available-lines entry without journey parameters', () => {
    const fixture = render();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('a[href="/preview/search"]')).toBeNull();
    expect(busLines.getAll).toHaveBeenCalledWith({ per_page: 50 });
    expect(busLines.findTripLines).not.toHaveBeenCalled();
  });
  it('integrates the search and filters into the shared header without a theme selector', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('app-page-header #search-title')?.textContent).toBe('Buscar linhas');
    expect(host.querySelector('app-page-header [role="search"] #line-search')).not.toBeNull();
    expect(host.querySelector('app-theme-switcher')).toBeNull();
    expect(host.querySelector('.theme-action')).toBeNull();
    expect(host.querySelector('.page-actions')?.matches(':empty')).toBe(true);
    host.querySelector<HTMLButtonElement>('.filters-toggle')?.click();
    fixture.detectChanges();
    expect(host.querySelector('app-page-header #search-origin')).not.toBeNull();
    expect(host.querySelector('app-page-header #search-destination')).not.toBeNull();
    expect(host.querySelector('.filters-toggle')?.getAttribute('aria-expanded')).toBe('true');
  });
  it('renders all results as compact cards and opens details using the database ID', () => {
    busLines.getAll.mockReturnValue(
      of([line, ...[2, 3, 4].map((id) => ({ ...line, id, code: String(id) }))]),
    );
    const fixture = render();
    expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(4);
    expect(
      fixture.nativeElement.querySelectorAll(
        '.compact-line.home-feed.feed-translucent .feed-status',
      ),
    ).toHaveLength(4);
    expect(fixture.nativeElement.querySelector('.compact-line-number').textContent).toBe(line.code);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-details').click();
    expect(navigate).toHaveBeenCalledWith(['/lines', 7]);
  });
  it('shows the compact real destination and result count without additional requests', () => {
    busLines.getAll.mockReturnValue(of([line]));
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('app-page-header .page-header-plain')).not.toBeNull();
    expect(host.querySelector('.search-result-count')?.textContent?.trim()).toBe(
      '1 linha encontrada',
    );
    expect(host.querySelector('.feed-destination')?.textContent).toBe(line.destination);
    expect(host.querySelector('.compact-details')?.getAttribute('title')).toBe(
      `${line.name} · ${line.origin} → ${line.destination}`,
    );
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.textContent).not.toMatch(/\d+\s*min\b|Frequência não informada/);
    const chips = host.querySelectorAll<HTMLButtonElement>('.search-chips button');
    expect(chips[0].getAttribute('aria-pressed')).toBe('true');
    expect(chips[1].disabled).toBe(true);
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(favorites.getFavorites).toHaveBeenCalledOnce();
  });

  it('clears a typed filter through the existing query action and restores real results', () => {
    busLines.getAll.mockReturnValue(of([line]));
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.search-clear')).toBeNull();
    component.query.set('inexistente');
    fixture.detectChanges();
    expect(host.querySelector('.search-result-count')?.textContent).toContain(
      '0 linhas encontradas',
    );
    expect(host.querySelector('app-line-card')).toBeNull();
    const clear = host.querySelector<HTMLButtonElement>('[aria-label="Limpar busca"]');
    expect(clear?.type).toBe('button');
    clear?.click();
    fixture.detectChanges();
    expect(component.query()).toBe('');
    expect(host.querySelector('.search-clear')).toBeNull();
    expect(host.querySelector('.search-result-count')?.textContent).toContain('1 linha encontrada');
    expect(host.querySelector('.compact-line-number')?.textContent).toBe(line.code);
    expect(busLines.getAll).toHaveBeenCalledOnce();
  });

  it('keeps a pending catalog distinct from zero results in the compact layout', () => {
    const response = new Subject<BusLine[]>();
    busLines.getAll.mockReturnValue(response);
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.search-results')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector('.search-result-count')).toBeNull();
    expect(host.querySelector('app-line-card')).toBeNull();
    response.next([line]);
    response.complete();
    fixture.detectChanges();
    expect(host.querySelector('.search-results')?.getAttribute('aria-busy')).toBe('false');
    expect(host.querySelector('.search-result-count')?.textContent).toContain('1 linha encontrada');
    expect(busLines.getAll).toHaveBeenCalledOnce();
  });

  it('adds and removes the real favorite ID without navigating from the heart', () => {
    busLines.getAll.mockReturnValue(of([line]));
    favorites.getFavorites
      .mockReturnValueOnce(of([]))
      .mockReturnValueOnce(of([{ ...line, favorite_id: 91 }]));
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-favorite').click();
    fixture.detectChanges();
    expect(favorites.addFavorite).toHaveBeenCalledWith(expect.objectContaining({ database_id: 7 }));
    expect(
      fixture.nativeElement.querySelector('.compact-favorite').getAttribute('aria-pressed'),
    ).toBe('true');
    fixture.nativeElement.querySelector('.compact-favorite').click();
    expect(favorites.removeFavorite).toHaveBeenCalledExactlyOnceWith(91);
    expect(navigate).not.toHaveBeenCalled();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.compact-favorite').getAttribute('aria-pressed'),
    ).toBe('false');
    expect(favorites.addFavorite).toHaveBeenCalledTimes(1);
  });
  it('disables favorite changes while their initial state is loading', () => {
    const pending = new Subject<BusLine[]>();
    favorites.getFavorites.mockReturnValue(pending);
    busLines.getAll.mockReturnValue(of([line]));
    const fixture = render();
    expect(fixture.nativeElement.querySelector('.compact-favorite').disabled).toBe(true);
    pending.next([{ ...line, isFavorite: true }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.compact-favorite').disabled).toBe(false);
    expect(
      fixture.nativeElement.querySelector('.compact-favorite').getAttribute('aria-pressed'),
    ).toBe('true');
  });
  it('preserves a saved line when removal fails and never opens details from its heart', () => {
    busLines.getAll.mockReturnValue(of([line]));
    favorites.getFavorites.mockReturnValue(of([{ ...line, favorite_id: 91 }]));
    favorites.removeFavorite.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-favorite').click();
    fixture.detectChanges();
    expect(favorites.removeFavorite).toHaveBeenCalledExactlyOnceWith(91);
    expect(fixture.componentInstance.filteredLines()[0]?.isFavorite).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.compact-favorite').getAttribute('aria-pressed'),
    ).toBe('true');
    expect(navigate).not.toHaveBeenCalled();
  });
  it('does not navigate to details using a SPTrans-only identifier', () => {
    busLines.getAll.mockReturnValue(of([{ ...line, database_id: null }]));
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-chevron').click();
    expect(navigate).not.toHaveBeenCalled();
  });
  it('filters by code, name, origin and destination without showing unrelated results', () => {
    const matchingLine = { ...line, name: 'Expresso Lapa', origin: 'Terminal Oeste' };
    busLines.getAll.mockReturnValue(
      of([
        matchingLine,
        {
          ...line,
          id: 2,
          database_id: 8,
          sptrans_id: 2,
          code: '15',
          name: 'Sé',
          origin: 'Praça da Sé',
          destination: 'Vila Mariana',
        },
      ]),
    );
    const fixture = render();
    for (const term of ['8000', 'expresso lapa', 'terminal oeste', 'centro']) {
      fixture.componentInstance.query.set(term);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(1);
      expect(fixture.componentInstance.filteredLines()).toEqual([matchingLine]);
      const card: HTMLElement = fixture.nativeElement.querySelector('.compact-line');
      expect(card.querySelector('.compact-line-number')?.textContent).toBe(matchingLine.code);
      expect(card.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
      expect(card.querySelector('.compact-details')?.getAttribute('title')).toBe(
        `${matchingLine.name} · ${matchingLine.origin} → ${matchingLine.destination}`,
      );
      expect(card.querySelector('.compact-details')?.getAttribute('aria-label')).toBe(
        `Ver detalhes da linha ${matchingLine.code}, ${matchingLine.name}. Sem previsão`,
      );
      expect(card.textContent).not.toContain('Sé');
    }
    fixture.componentInstance.query.set('inexistente');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('Nenhuma linha encontrada');
  });
  it('requests server results after typing and cancels stale requests', async () => {
    vi.useFakeTimers();
    try {
      const fixture = render();
      const first = new Subject<BusLine[]>();
      const second = new Subject<BusLine[]>();
      busLines.getAll.mockReturnValueOnce(first).mockReturnValueOnce(second);
      fixture.componentInstance.onQueryChange('Lapa');
      await vi.advanceTimersByTimeAsync(250);
      expect(busLines.getAll).toHaveBeenLastCalledWith({ term: 'Lapa', per_page: 50 });
      fixture.componentInstance.onQueryChange('Centro');
      await vi.advanceTimersByTimeAsync(250);
      expect(first.observed).toBe(false);
      second.next([line]);
      second.complete();
      expect(fixture.componentInstance.isLoading()).toBe(false);
      expect(fixture.componentInstance.filteredLines()).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
  it('filters by known direction and favorites while leaving unknown directions unclassified', () => {
    busLines.getAll.mockReturnValue(
      of([
        line,
        { ...line, id: 2, database_id: 8, code: '15', direction: 1 },
        { ...line, id: 3, database_id: 9, code: '152', direction: 2 },
      ]),
    );
    favorites.getFavorites.mockReturnValue(of([{ ...line, id: 2, database_id: 8 }]));
    const fixture = render();
    fixture.componentInstance.direction.set(1);
    expect(fixture.componentInstance.filteredLines().map((line) => line.code)).toEqual(['15']);
    fixture.componentInstance.direction.set(2);
    expect(fixture.componentInstance.filteredLines().map((line) => line.code)).toEqual(['152']);
    fixture.componentInstance.direction.set(0);
    fixture.componentInstance.onlyFavorites.set(true);
    expect(fixture.componentInstance.filteredLines().map((line) => line.code)).toEqual(['15']);
  });
  it('opens the additional filters and shows a retry state on loading failure', () => {
    busLines.getAll.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = render();
    fixture.nativeElement.querySelector('.filters-toggle').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#search-origin')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Não foi possível carregar',
    );
    busLines.getAll.mockReturnValue(of([line]));
    fixture.nativeElement.querySelector('[role="alert"] button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(1);
  });
  it('receives origin and destination from Home and starts the existing route search', () => {
    const fixture = render({ from: 'Terminal Lapa', to: 'Praça da Sé' });
    expect(fixture.componentInstance.fromTerm).toBe('Terminal Lapa');
    expect(fixture.componentInstance.toTerm).toBe('Praça da Sé');
    expect(busLines.findTripLines).toHaveBeenCalledWith('Terminal Lapa', 'Praça da Sé');
  });
  it('uses the existing nearby flow when only an origin is supplied', () => {
    render({ from: 'Terminal Lapa' });
    expect(busLines.findNearby).toHaveBeenCalledWith('Terminal Lapa');
    expect(busLines.findTripLines).not.toHaveBeenCalled();
  });

  it('distingue uma consulta de proximidade válida e vazia de um endereço não encontrado', () => {
    busLines.findNearby.mockReturnValueOnce(of({ ...nearbyResult, lines: [] }));
    const fixture = render({ from: 'Origem de teste' });
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('Nenhuma linha encontrada');
    expect(host.querySelector('[role="alert"]')).toBeNull();

    busLines.findNearby.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    const component = fixture.componentInstance;
    component.onFromInput('Outra origem');
    component.confirmAddressSearch();
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Endereço não encontrado');
    expect(host.textContent).not.toContain('Nenhuma linha encontrada');
  });

  it('descarta o resultado anterior quando a proximidade falha e repete a origem e os filtros', () => {
    busLines.findNearby.mockReturnValueOnce(of(nearbyResult));
    const fixture = render({ from: 'Primeira origem' });
    const host: HTMLElement = fixture.nativeElement;
    const component = fixture.componentInstance;
    expect(host.querySelectorAll('.compact-line')).toHaveLength(1);

    const pending = new Subject<NearbyResponse>();
    busLines.findNearby.mockReturnValueOnce(pending);
    component.direction.set(1);
    component.onlyFavorites.set(true);
    component.onQueryChange('Lapa');
    const origin = host.querySelector<HTMLInputElement>('#search-origin');
    if (!origin) throw new Error('Campo de origem ausente');
    origin.value = '  Segunda origem  ';
    origin.dispatchEvent(new Event('input'));
    origin.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(host.querySelector('.search-results')?.getAttribute('aria-busy')).toBe('true');
    expect(component.allLines()).toEqual([]);

    pending.error(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('linhas próximas');
    expect(host.textContent).not.toContain('Nenhuma linha encontrada');
    expect(host.querySelectorAll('.compact-line')).toHaveLength(0);

    favorites.getFavorites.mockReturnValue(of([line]));
    component.loadFavorites();
    busLines.findNearby.mockReturnValueOnce(
      of({ ...nearbyResult, lines: [{ ...nearbyResult.lines[0], direction: 1 }] }),
    );
    host.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    fixture.detectChanges();
    expect(busLines.findNearby.mock.calls).toEqual([
      ['Primeira origem'],
      ['Segunda origem'],
      ['Segunda origem'],
    ]);
    expect(busLines.getAll).not.toHaveBeenCalled();
    expect(component.query()).toBe('Lapa');
    expect(component.direction()).toBe(1);
    expect(component.onlyFavorites()).toBe(true);
    expect(host.querySelectorAll('.compact-line')).toHaveLength(1);
  });

  it('cancela um trajeto antigo ao editar o destino e ignora sua resposta tardia', () => {
    const earlier = new Subject<BusLine[]>();
    busLines.findTripLines.mockReturnValueOnce(earlier);
    const fixture = render({ from: 'Origem de teste', to: 'Primeiro destino' });
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    expect(earlier.observed).toBe(true);

    component.onToInput('Segundo destino');
    expect(earlier.observed).toBe(false);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Nenhuma linha encontrada');
    expect(component.allLines()).toEqual([]);
    const current = { ...line, id: 101, code: '15' };
    busLines.findTripLines.mockReturnValueOnce(of([current]));
    component.confirmAddressSearch();
    earlier.next([line]);
    earlier.complete();
    fixture.detectChanges();

    expect(busLines.findTripLines).toHaveBeenLastCalledWith('Origem de teste', 'Segundo destino');
    expect(component.allLines().map((item) => item.code)).toEqual(['15']);
    expect(host.querySelectorAll('.compact-line')).toHaveLength(1);
  });

  it('sinaliza a falha total mesmo com fontes textuais dispensadas para endereços longos', () => {
    const failure = throwError(() => new HttpErrorResponse({ status: 503 }));
    busLines.findTripLines.mockReturnValue(failure);
    busLines.findNearby.mockReturnValue(failure);
    const from = 'O'.repeat(101);
    const to = 'D'.repeat(101);
    const fixture = render({ from, to });
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('linhas para este trajeto');
    expect(host.textContent).not.toContain('Nenhuma linha encontrada');
    expect(busLines.getAll).not.toHaveBeenCalled();

    busLines.findTripLines.mockReturnValue(of([line]));
    busLines.findNearby.mockReturnValue(of({ ...nearbyResult, lines: [] }));
    host.querySelector<HTMLButtonElement>('[role="alert"] button')?.click();
    fixture.detectChanges();
    expect(busLines.findTripLines.mock.calls).toEqual([
      [from, to],
      [from, to],
    ]);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelectorAll('.compact-line')).toHaveLength(1);
  });

  it('mostra resultados das fontes disponíveis quando uma consulta textual falha', () => {
    const directLine = { ...line, id: 101, code: '15' };
    const originOnly = { ...line, id: 102, code: '16', distance_km: 1 };
    busLines.findTripLines.mockReturnValue(of([directLine, { ...directLine }]));
    busLines.getAll
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValueOnce(of([line]));
    busLines.findNearby.mockReturnValueOnce(
      of({ ...nearbyResult, lines: [...nearbyResult.lines, originOnly] }),
    );
    const fixture = render({ from: 'Origem de teste', to: 'Destino de teste' });
    const host: HTMLElement = fixture.nativeElement;
    const partial = host.querySelector('.search-empty[role="status"]');
    expect(partial?.textContent).toContain('podem estar incompletos');
    expect(fixture.componentInstance.allLines().map((item) => item.code)).toEqual([
      '15',
      line.code,
    ]);
    expect(host.querySelectorAll('.compact-line')).toHaveLength(2);

    busLines.getAll.mockReturnValue(of([line]));
    partial?.querySelector('button')?.click();
    fixture.detectChanges();
    expect(busLines.findTripLines).toHaveBeenCalledTimes(2);
    expect(busLines.findTripLines).toHaveBeenLastCalledWith('Origem de teste', 'Destino de teste');
    expect(host.textContent).not.toContain('podem estar incompletos');
    expect(host.querySelectorAll('.compact-line')).toHaveLength(1);
  });

  it('distingue falha parcial sem resultados de um trajeto consultado com sucesso e vazio', () => {
    busLines.findTripLines.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    const fixture = render({ from: 'Origem de teste', to: 'Destino de teste' });
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('podem estar incompletos');
    expect(host.textContent).not.toContain('Nenhuma linha encontrada');

    host.querySelector<HTMLButtonElement>('.search-empty[role="status"] button')?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Nenhuma linha encontrada');
    expect(host.textContent).not.toContain('podem estar incompletos');
  });

  it('intersecta e deduplica resultados textuais sem incluir linhas só de uma extremidade', () => {
    const unrelated = { ...line, id: 2, database_id: 8, code: '15' };
    busLines.getAll
      .mockReturnValueOnce(of([line, { ...line }, unrelated]))
      .mockReturnValueOnce(of([{ ...line, origin: ' LÁPA ', destination: ' centro ' }]));
    const fixture = render({ from: 'Origem de teste', to: 'Destino de teste' });
    expect(fixture.componentInstance.allLines().map((item) => item.database_id)).toEqual([7]);
    expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(1);
    expect(fixture.componentInstance.isLoading()).toBe(false);
  });

  it('usa linhas do trajeto sem duplicatas quando as consultas textuais e próximas estão vazias', () => {
    busLines.findTripLines.mockReturnValue(of([line, { ...line }]));
    const fixture = render({ from: 'Origem de teste', to: 'Destino de teste' });
    expect(fixture.componentInstance.allLines().map((item) => item.code)).toEqual(['8000-10']);
    expect(fixture.componentInstance.isLoading()).toBe(false);
  });

  it('não usa fallback de trajeto quando há resultados textuais sem linha em comum', () => {
    busLines.getAll
      .mockReturnValueOnce(of([line]))
      .mockReturnValueOnce(of([{ ...line, id: 2, code: '15' }]));
    busLines.findTripLines.mockReturnValue(of([line]));
    const fixture = render({ from: 'Origem de teste', to: 'Destino de teste' });
    expect(fixture.componentInstance.allLines()).toEqual([]);
    expect(fixture.componentInstance.isLoading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Nenhuma linha encontrada');
  });

  for (const [originLength, destinationLength] of [
    [101, 100],
    [100, 200],
    [200, 200],
    [100, 100],
  ]) {
    it(`preserva o trajeto com origem de ${originLength} e destino de ${destinationLength} caracteres`, () => {
      const from = 'O'.repeat(originLength);
      const to = 'D'.repeat(destinationLength);
      const nearbyLine = { ...line, distance_km: 0.5 };
      busLines.findNearby.mockImplementation((address: string) =>
        of({
          origin: { address, lat: -23.55, lng: -46.63 },
          lines: [nearbyLine],
        }),
      );
      busLines.findTripLines.mockReturnValue(of([line]));
      busLines.getAll.mockReturnValue(of([line]));

      const fixture = render({ from, to });

      expect(busLines.findTripLines).toHaveBeenCalledWith(from, to);
      expect(busLines.findNearby.mock.calls).toEqual([
        [from, 2],
        [to, 2],
      ]);
      const eligibleTerms = [from, to].filter((term) => term.length <= 100);
      expect(busLines.getAll.mock.calls).toEqual(
        eligibleTerms.map((term) => [{ term, per_page: 100 }]),
      );
      expect(fixture.componentInstance.fromTerm).toBe(from);
      expect(fixture.componentInstance.toTerm).toBe(to);
      expect(fixture.componentInstance.allLines().map((item) => item.database_id)).toEqual([7]);
      expect(fixture.componentInstance.isLoading()).toBe(false);
      expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(1);
    });
  }

  describe('GPS e geocodificação controlados pelo teste', () => {
    const getCurrentPosition = vi.fn<Geolocation['getCurrentPosition']>();
    const position: GeolocationPosition = {
      coords: {
        latitude: -23.55,
        longitude: -46.63,
        accuracy: 10,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
        toJSON: () => ({}),
      },
      timestamp: 0,
      toJSON: () => ({}),
    };
    let original: PropertyDescriptor | undefined;

    beforeEach(() => {
      original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
      getCurrentPosition.mockReset();
      busLines.findNearby.mockReturnValue(
        of({
          origin: { address: 'Origem de teste', lat: -23.55, lng: -46.63 },
          lines: [],
        }),
      );
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: { getCurrentPosition },
      });
    });
    afterEach(() => {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    });

    it('consulta o endereço do GPS e inicia a busca próxima após a resposta', () => {
      const fixture = render();
      const address = new Subject<string>();
      busLines.reverseGeocode.mockReturnValue(address);
      getCurrentPosition.mockImplementation((success) => success(position));
      fixture.componentInstance.useCurrentLocation();
      expect(busLines.reverseGeocode).toHaveBeenCalledWith(-23.55, -46.63);
      expect(fixture.componentInstance.isLocating()).toBe(true);
      expect(busLines.findNearby).not.toHaveBeenCalled();
      address.next('Origem de teste');
      address.complete();
      expect(fixture.componentInstance.fromTerm).toBe('Origem de teste');
      expect(busLines.findNearby).toHaveBeenCalledWith('Origem de teste');
      expect(fixture.componentInstance.isLocating()).toBe(false);
    });

    it('preserva o fallback atual de coordenadas quando a geocodificação falha', () => {
      const fixture = render();
      busLines.reverseGeocode.mockReturnValue(throwError(() => new Error('offline')));
      getCurrentPosition.mockImplementation((success) => success(position));
      fixture.componentInstance.useCurrentLocation();
      expect(fixture.componentInstance.fromTerm).toBe('-23.55000, -46.63000');
      expect(busLines.findNearby).toHaveBeenCalledWith('-23.55000, -46.63000');
      expect(fixture.componentInstance.isLocating()).toBe(false);
    });

    it('libera o carregamento e informa a recusa de GPS sem chamar a API', () => {
      const fixture = render();
      const toast = vi.spyOn(TestBed.inject(ToastService), 'show').mockImplementation(() => {});
      getCurrentPosition.mockImplementation((_success, failure) => {
        failure?.({
          code: 1,
          message: 'Permissão negada no teste',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        });
      });
      fixture.componentInstance.useCurrentLocation();
      expect(fixture.componentInstance.isLocating()).toBe(false);
      expect(busLines.reverseGeocode).not.toHaveBeenCalled();
      expect(busLines.findNearby).not.toHaveBeenCalled();
      expect(toast).toHaveBeenCalledWith('Erro ao obter localização', 'error');
    });
  });
});
