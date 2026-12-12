import { Component, input } from '@angular/core';
import { By } from '@angular/platform-browser';
import { MapComponent } from '../../shared/components/map/map.component';
import { ThemeService } from '../../core/services/theme.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { LineCardPresentation } from '../../shared/components/line-card/line-card-presentation';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { HomeComponent } from './home.component';
import { JourneyPatternsService } from '../../core/services/journey-patterns.service';
import { RealtimeService } from '../../core/services/real-time.service';
import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import { OperationalJourneyPatternsResponseSchema } from '../../core/schemas/journey-pattern.schema';
import { operationalJourneyFixture } from '../../../testing/fixtures/journey-pattern.fixture';

@Component({ selector: 'app-map', standalone: true, template: '' })
class HomeMapStub {
  height = input<number | string>(400);
  centerLat = input(-23.5505);
  centerLng = input(-46.6333);
  showZoomControls = input(true);
  adaptiveBusMarkers = input(false);
  userPoint = input<unknown>(null);
  buses = input<unknown[]>([]);
  routePoints = input<unknown[]>([]);
  compact = input(false);
  journeyMode = input(false);
  journeyPattern = input<JourneyPattern | null>(null);
  popupLine = input<BusLine | null>(null);
  popupLines = input<ReadonlyMap<string, BusLine> | null>(null);
  fitKey = input<string | number | null>(null);
}

describe('HomeComponent', () => {
  const line = {
    id: 7,
    database_id: 7,
    sptrans_id: 33624,
    code: '8000-10',
    name: 'Linha de teste',
    origin: 'Origem',
    destination: 'Destino',
    buses: [],
    isFavorite: false,
  };
  const busLines = { getAll: vi.fn(), findNearby: vi.fn(), reverseGeocode: vi.fn() };
  const favorites = { getFavorites: vi.fn(), addFavorite: vi.fn() };
  const auth = { getUser: vi.fn(() => ({ name: 'Ana Silva' })) };
  const journeys = { getOperational: vi.fn() };
  const realtime = { getBuses: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    journeys.getOperational.mockReturnValue(of({ data: { status: 'unavailable', patterns: [] } }));
    realtime.getBuses.mockReturnValue(of([]));
    busLines.getAll.mockReturnValue(of([line]));
    favorites.getFavorites.mockReturnValue(of([]));
    favorites.addFavorite.mockReturnValue(of({}));
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: BusLinesService, useValue: busLines },
        { provide: FavoritesService, useValue: favorites },
        { provide: JourneyPatternsService, useValue: journeys },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    TestBed.overrideComponent(HomeComponent, {
      remove: { imports: [MapComponent] },
      add: { imports: [HomeMapStub] },
    });
  });

  function render() {
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('binds the selected operational GTFS, live buses and trusted destination to the Home', () => {
    const response = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture());
    journeys.getOperational.mockReturnValueOnce(of(response));
    const bus = {
      prefix: 'unit-home',
      lat: -23.55,
      lng: -46.63,
      accessible: false,
      status: 'moving',
    };
    realtime.getBuses.mockReturnValueOnce(of([bus]));
    const fixture = render();
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    expect(map.popupLine()).toBeNull();
    fixture.componentInstance.selectedMapLineId.set(line.database_id);
    fixture.detectChanges();
    expect(journeys.getOperational).toHaveBeenCalledWith(line.database_id);
    expect(map.journeyMode()).toBe(true);
    expect(map.journeyPattern()).toEqual(response.data.patterns[0]);
    expect(map.buses()).toEqual([bus]);
    expect(map.popupLine()?.database_id).toBe(line.database_id);
    expect(fixture.componentInstance.cardLine(line).destination).toBe('Origin');
    fixture.componentInstance.gpsFix.set({ point: { lat: -22, lng: -46 }, accuracyMeters: 20 });
    fixture.detectChanges();
    expect(map.buses()).toEqual([]);
    expect(realtime.getBuses).toHaveBeenCalledTimes(1);
  });

  it('shows real favorites as a selectable Home source and retains details navigation', () => {
    const saved = { ...line, id: 9, database_id: 9, code: 'FAVORITA' };
    favorites.getFavorites.mockReturnValueOnce(of([saved]));
    const fixture = render();
    fixture.componentInstance.showFavoritesOnMap();
    fixture.detectChanges();
    expect(fixture.componentInstance.visibleLines()).toEqual([saved]);
    expect(journeys.getOperational).toHaveBeenLastCalledWith(9);
    expect(fixture.nativeElement.querySelector('.compact-line-number')?.textContent).toBe(
      'FAVORITA',
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-details').click();
    expect(navigate).toHaveBeenCalledWith(['/lines', 9]);
  });

  it('automatically renders all three visible line fleets and filters without another request', () => {
    busLines.getAll.mockReturnValueOnce(
      of([
        line,
        { ...line, id: 8, database_id: 8, direction: 2 },
        { ...line, id: 9, database_id: 9, code: 'OUTRA' },
      ]),
    );
    realtime.getBuses.mockImplementation((id: number) =>
      of([
        { prefix: `fixture-${id}`, lat: -23.55, lng: -46.63, accessible: false, status: 'moving' },
      ]),
    );
    const fixture = render();
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    expect(fixture.componentInstance.mapLineFilterId()).toBeNull();
    expect(map.buses()).toHaveLength(3);
    expect(map.popupLines()?.get('fixture-8')?.database_id).toBe(8);
    expect(map.journeyPattern()).toBeNull();
    expect(map.journeyMode()).toBe(false);
    expect(realtime.getBuses).toHaveBeenCalledTimes(3);
    fixture.componentInstance.selectedMapLineId.set(8);
    fixture.detectChanges();
    expect(map.buses()).toEqual([expect.objectContaining({ prefix: 'fixture-8' })]);
    expect(map.popupLine()?.database_id).toBe(8);
    expect(realtime.getBuses).toHaveBeenCalledTimes(3);
    fixture.componentInstance.selectedMapLineId.set(null);
    fixture.detectChanges();
    expect(map.buses()).toHaveLength(3);
    expect(fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub)).toBe(
      map,
    );
    expect(busLines.getAll).toHaveBeenCalledOnce();
  });

  it('groups header controls and explicitly uses the horizontal homeFeed without invented data', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.home-header > .home-avatar')?.getAttribute('href')).toBe(
      '/profile',
    );
    expect(host.querySelector('.home-header-controls .home-theme-button')).not.toBeNull();
    expect(
      host.querySelector('.home-header-controls .home-notification')?.getAttribute('aria-label'),
    ).toBe('Notificações indisponíveis');
    expect(host.querySelector('.compact-line.home-feed .feed-status')).not.toBeNull();
    expect(host.querySelector('.compact-symbol')).toBeNull();
    expect(host.querySelector('.home-card-icon')).toBeNull();
    expect(host.textContent).not.toMatch(/Horário indisponível|Frequência não informada/);
    expect(host.querySelector('.compact-line-number')?.textContent).toBe(line.code);
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.querySelector('.compact-buses')).toBeNull();
    expect(host.textContent).not.toMatch(/Casa|Trabalho|\d+\s*min\b/);
    expect(busLines.getAll).toHaveBeenCalledOnce();
  });

  it('composes the real planner, quick links and radar without duplicating controls or requests', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const component = fixture.componentInstance;
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    const requests = realtime.getBuses.mock.calls.length;
    expect(host.querySelectorAll('[aria-label="Usar localização atual"]')).toHaveLength(1);
    const gps = host.querySelector<HTMLButtonElement>('.journey-form .gps-button');
    expect(gps?.type).toBe('button');
    const locate = vi.spyOn(component, 'useCurrentLocation').mockImplementation(() => undefined);
    gps?.click();
    expect(locate).toHaveBeenCalledOnce();
    expect(host.querySelector('label[for="home-origin"]')?.textContent).toBe('Origem');
    expect(host.querySelector('label[for="home-destination"]')?.textContent).toBe('Destino');
    expect(host.querySelector('.home-shortcuts a[href="/map"]')?.textContent).toContain(
      'Mapa ao vivo',
    );
    expect(host.querySelector('.home-shortcuts a[href="/favorites"]')?.textContent).toContain('0');
    expect(host.querySelector('#home-map-title')?.textContent).toBe('Radar de ônibus');
    expect(host.querySelector('.home-map-link')?.getAttribute('href')).toBe('/map');
    const filters = host.querySelector<HTMLDetailsElement>('.home-map-filters');
    expect(filters?.open).toBe(false);
    filters?.querySelector('summary')?.click();
    fixture.detectChanges();
    expect(filters?.open).toBe(true);
    expect(filters?.querySelector('#home-map-line')).not.toBeNull();
    expect(fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub)).toBe(
      map,
    );
    expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(host.querySelector('.feed-with-destination .feed-destination')?.textContent).toBe(
      line.destination,
    );
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.textContent).not.toMatch(/Intervalo|\d+\s*min\b/);
  });

  it('keeps real initials on a matching token surface across all theme preferences', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const avatar = host.querySelector<HTMLAnchorElement>('.home-header .home-avatar');
    if (!avatar) throw new Error('Missing account avatar');
    const theme = TestBed.inject(ThemeService);
    const previous = theme.theme();
    const requests = realtime.getBuses.mock.calls.length;
    try {
      for (const mode of ['light', 'dark', 'system'] as const) {
        theme.set(mode);
        fixture.detectChanges();
        expect(host.querySelector('.home-avatar')).toBe(avatar);
        expect(avatar.textContent).toBe('AS');
        expect(avatar.getAttribute('href')).toBe('/profile');
        const styles = Array.from(document.styleSheets)
          .flatMap((sheet) => Array.from(sheet.cssRules))
          .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
          .find(
            (rule) =>
              rule.selectorText.includes('.home-header') &&
              rule.selectorText.includes('.home-avatar') &&
              avatar.matches(rule.selectorText),
          );
        expect(styles?.style.getPropertyValue('background')).toBe('var(--bg-card)');
        expect(styles?.style.getPropertyValue('color')).toBe('var(--text-main)');
        expect(styles?.style.getPropertyValue('border-radius')).toBe('50%');
      }
      expect(busLines.getAll).toHaveBeenCalledOnce();
      expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    } finally {
      theme.set(previous);
    }
  });

  it('renders an honestly unavailable notification and a neutral location before GPS', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.home-user h1')?.textContent).toContain('Ana');
    expect(host.querySelector('.home-user p')?.textContent).toContain('Escolha sua origem');
    expect(host.querySelector('.home-notification')?.getAttribute('role')).toBe('img');
    expect(host.querySelector('.home-notification')?.getAttribute('aria-label')).toBe(
      'Notificações indisponíveis',
    );
    expect(host.querySelector('button.home-notification')).toBeNull();
    expect(host.querySelector('.home-theme-button')).not.toBeNull();
  });

  it('always gives Leaflet a positive numeric height and a definite frame without GPS', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    const canvas = host.querySelector<HTMLElement>('.home-map-canvas');
    expect(component.gpsFix()).toBeNull();
    expect(map.height()).toBe(component.homeMapHeight);
    expect(typeof map.height()).toBe('number');
    expect(component.homeMapHeight).toBeGreaterThan(200);
    expect(canvas?.style.height).toBe(`${component.homeMapHeight + 2}px`);
    expect(map.centerLat()).toBe(-23.5505);
    expect(map.centerLng()).toBe(-46.6333);
    expect(map.showZoomControls()).toBe(true);
    expect(canvas?.querySelector('app-map')).not.toBeNull();
    expect(host.querySelector('.home-map-canvas .home-vehicle-status')).toBeNull();
    expect(busLines.findNearby).not.toHaveBeenCalled();
    expect(busLines.reverseGeocode).not.toHaveBeenCalled();
  });

  it('keeps filtering accessible without showing another field in the initial layout', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.line-filter')).toBeNull();
    const toggle = host.querySelector<HTMLButtonElement>('.home-filter-toggle');
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('#home-lines-filter input')).not.toBeNull();
    expect(host.querySelector('.home-all-lines')?.getAttribute('href')).toBe('/search');
    expect(busLines.getAll).toHaveBeenCalledOnce();
  });

  it('suppresses only duplicated route presentation and preserves details and favorites actions', () => {
    const repeated = { ...line, name: 'ORIGEM → DESTINO' };
    busLines.getAll.mockReturnValueOnce(of([repeated]));
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const card = host.querySelector('app-line-card');
    expect(card?.classList.contains('home-route-repeated')).toBe(true);
    expect(card?.textContent).not.toContain(repeated.name);
    expect(card?.querySelector('.compact-details')?.getAttribute('aria-label')).toContain(
      repeated.name,
    );
    expect(component.lineNameIncludesRoute({ ...repeated, origin: '' })).toBe(false);
    expect(
      component.lineNameIncludesRoute({
        ...repeated,
        name: 'Terminal Lapa',
        origin: 'Terminal Lapa',
        destination: 'Lapa',
      }),
    ).toBe(false);
    expect(component.lineNameIncludesRoute({ ...repeated, name: 'Préorigem → DESTINO' })).toBe(
      false,
    );
    expect(component.lineNameIncludesRoute({ ...repeated, destination: 'Outro destino' })).toBe(
      false,
    );
    expect(component.lineNameIncludesRoute({ ...repeated, destination: repeated.origin })).toBe(
      false,
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    card?.querySelector<HTMLButtonElement>('.compact-details')?.click();
    expect(navigate).toHaveBeenCalledWith(['/lines', 7]);
    card?.querySelector<HTMLButtonElement>('.compact-favorite')?.click();
    fixture.detectChanges();
    expect(favorites.addFavorite).toHaveBeenCalledWith(repeated);
    expect(card?.querySelector('.compact-favorite')?.getAttribute('aria-pressed')).toBe('true');
    card?.querySelector<HTMLButtonElement>('.compact-favorite')?.click();
    expect(navigate).toHaveBeenCalledWith(['/favorites']);
    const note = host.querySelector('.home-map-note');
    const list = host.querySelector('.home-lines');
    if (!note || !list) throw new Error('Missing list or route context');
    expect(list.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.textContent).toContain('Informe a origem');
  });

  it('places one search card above the contextual map and the compact real line list', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('form.journey-form')).toHaveLength(1);
    expect(host.querySelectorAll('#home-origin')).toHaveLength(1);
    expect(host.querySelectorAll('#home-destination')).toHaveLength(1);
    const sections = Array.from(host.querySelector('.home-content')?.children ?? []);
    expect(sections.findIndex((section) => section.matches('form'))).toBeLessThan(
      sections.findIndex((section) => section.matches('.home-map-section')),
    );
    expect(sections.findIndex((section) => section.matches('.home-map-section'))).toBeLessThan(
      sections.findIndex((section) => section.matches('.home-lines')),
    );
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    expect(map.buses()).toEqual([]);
    expect(map.routePoints()).toEqual([]);
    expect(fixture.componentInstance.mapOrigin()).toBeNull();
    expect(host.querySelector('.home-map-note')?.textContent).toContain('Informe a origem');
    expect(host.textContent).not.toMatch(/Casa|Trabalho|Chega em/);
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(busLines.findNearby).not.toHaveBeenCalled();
    expect(host.querySelector('app-map-bottom-sheet')).toBeNull();
  });

  it('uses only the real queried origin to center the map and never promises destination coverage', () => {
    busLines.findNearby.mockReturnValue(
      of({ origin: { address: 'Origem consultada', lat: -23.52, lng: -46.64 }, lines: [line] }),
    );
    const fixture = render();
    fixture.componentInstance.fromTerm = 'Origem consultada';
    fixture.componentInstance.toTerm = 'Destino distante';
    fixture.componentInstance.loadNearby();
    fixture.detectChanges();
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    expect(map.centerLat()).toBe(-23.52);
    expect(map.centerLng()).toBe(-46.64);
    expect(map.buses()).toEqual([]);
    expect(map.routePoints()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.home-map-caption').textContent).toContain(
      'Origem consultada',
    );
    expect(fixture.nativeElement.querySelector('.home-map-note').textContent).toContain(
      'destino deve ser verificado',
    );
    expect(busLines.findNearby).toHaveBeenCalledOnce();
    expect(busLines.getAll).toHaveBeenCalledOnce();
  });

  it('discards obsolete map regions when another nearby request fails', () => {
    busLines.findNearby.mockReturnValueOnce(
      of({ origin: { address: 'Origem', lat: -23.5, lng: -46.6 }, lines: [line] }),
    );
    const fixture = render();
    fixture.componentInstance.fromTerm = 'Origem';
    fixture.componentInstance.loadNearby();
    expect(fixture.componentInstance.mapOrigin()).not.toBeNull();
    busLines.findNearby.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.componentInstance.fromTerm = 'Outra origem';
    fixture.componentInstance.loadNearby();
    fixture.detectChanges();
    expect(fixture.componentInstance.mapOrigin()).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'indisponível',
    );
    expect(
      fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub).routePoints(),
    ).toEqual([]);
  });

  it('toggles the resolved theme with one button and preserves an accessible system preference', () => {
    const fixture = render();
    const theme = TestBed.inject(ThemeService);
    const host: HTMLElement = fixture.nativeElement;
    theme.set('light');
    fixture.detectChanges();
    const button = host.querySelector<HTMLButtonElement>('.home-theme-button');
    if (!button) throw new Error('Missing theme button');
    expect(host.querySelector('app-theme-switcher')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe('home-theme-help');
    expect(button.getAttribute('aria-label')).toContain('Ativar tema escuro');
    const icon = fixture.debugElement.query(By.css('.home-theme-button app-icon'));
    expect(icon.injector.get(IconComponent).name()).toBe('moon');
    expect((icon.nativeElement as HTMLElement).style.color).toBe('');
    button.click();
    fixture.detectChanges();
    expect(theme.theme()).toBe('dark');
    expect(localStorage.getItem('mobility-theme')).toBe('dark');
    expect(icon.injector.get(IconComponent).name()).toBe('sun');
    expect((icon.nativeElement as HTMLElement).style.color).toBe('rgb(234, 179, 8)');
    expect(button.getAttribute('aria-label')).toContain('Ativar tema claro');
    button.click();
    fixture.detectChanges();
    expect(theme.theme()).toBe('light');
    expect(localStorage.getItem('mobility-theme')).toBe('light');
    expect(icon.injector.get(IconComponent).name()).toBe('moon');
    expect((icon.nativeElement as HTMLElement).style.color).toBe('');
    const preference = host.querySelector<HTMLDetailsElement>('.home-theme-preferences');
    preference?.querySelector('summary')?.click();
    expect(preference?.open).toBe(true);
    const system = host.querySelector<HTMLInputElement>('.home-theme-preferences input');
    if (!system) throw new Error('Missing system theme preference');
    system.checked = true;
    system.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(theme.theme()).toBe('system');
    expect(localStorage.getItem('mobility-theme')).toBe('system');
    expect(button.getAttribute('aria-label')).toContain('sistema');
    const wasDark = theme.isDark();
    button.click();
    expect(theme.theme()).toBe(wasDark ? 'light' : 'dark');
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(busLines.findNearby).not.toHaveBeenCalled();
    theme.set('system');
  });

  it.each([false, true])('represents the target theme when the system is dark=%s', (dark) => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: dark,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const fixture = render();
    try {
      const theme = TestBed.inject(ThemeService);
      theme.set('system');
      fixture.detectChanges();
      const icon = fixture.debugElement.query(By.css('.home-theme-button app-icon'));
      const button: HTMLButtonElement = fixture.debugElement.query(
        By.css('.home-theme-button'),
      ).nativeElement;
      expect(theme.isDark()).toBe(dark);
      expect(icon.injector.get(IconComponent).name()).toBe(dark ? 'sun' : 'moon');
      expect((icon.nativeElement as HTMLElement).style.color).toBe(dark ? 'rgb(234, 179, 8)' : '');
      expect(button.getAttribute('aria-label')).toContain(
        dark ? 'Ativar tema claro' : 'Ativar tema escuro',
      );
      expect(localStorage.getItem('mobility-theme')).toBe('system');
      button.click();
      expect(theme.theme()).toBe(dark ? 'light' : 'dark');
      expect(localStorage.getItem('mobility-theme')).toBe(dark ? 'light' : 'dark');
      theme.set('system');
    } finally {
      fixture.destroy();
      vi.unstubAllGlobals();
    }
  });

  it('preserves theme state without changing page data or requests', () => {
    const fixture = render();
    const theme = TestBed.inject(ThemeService);
    for (const mode of ['dark', 'light'] as const) {
      theme.set(mode);
      fixture.detectChanges();
      expect(theme.theme()).toBe(mode);
      expect(fixture.nativeElement.querySelector('.home-theme-button')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-map')).not.toBeNull();
      expect(busLines.getAll).toHaveBeenCalledOnce();
      expect(busLines.findNearby).not.toHaveBeenCalled();
    }
    theme.set('system');
  });

  it('uses the authenticated user and renders lines returned by the official service', () => {
    const fixture = render();
    expect(fixture.nativeElement.textContent).toContain('Ana');
    expect(fixture.nativeElement.textContent).toContain('8000-10');
    expect(busLines.getAll).toHaveBeenCalledWith({ per_page: 30 });
    expect(fixture.nativeElement.textContent).not.toMatch(/\d+\s*min\b/);
  });

  it('binds optional card data by internal line ID without replacing the map or fetching again', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const map = host.querySelector('app-map');
    expect(host.querySelector('.compact-metrics')).toBeNull();
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    fixture.componentInstance.linePresentations.set(
      new Map<number, LineCardPresentation>([
        [
          line.database_id,
          {
            nextArrival: { minutes: 6, sourceLabel: 'Previsão explícita da fixture' },
            distance: {
              meters: 180,
              subject: 'stop',
              referenceLabel: 'origem da busca',
              sourceLabel: 'Cálculo da fixture',
            },
          },
        ],
      ]),
    );
    fixture.detectChanges();
    expect(host.querySelector('.feed-summary')?.textContent).toContain('Prev. 6 min');
    expect(host.querySelector('.feed-summary')?.textContent).toContain('Parada: 180 m');
    expect(host.querySelector('.feed-summary')?.textContent).toContain('origem da busca');
    expect(host.querySelector('app-map')).toBe(map);
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(busLines.findNearby).not.toHaveBeenCalled();
    fixture.componentInstance.linePresentations.set(new Map());
    fixture.detectChanges();
    expect(host.querySelector('.compact-metrics')).toBeNull();
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
  });

  it('renders every returned card and filters the feed locally', () => {
    busLines.getAll.mockReturnValue(
      of([
        line,
        { ...line, id: 8, database_id: 8, name: 'Terminal Lapa' },
        { ...line, id: 9, database_id: 9, name: 'Praça da Sé' },
        { ...line, id: 10, database_id: 10, name: 'Vila Mariana' },
      ]),
    );
    const fixture = render();
    expect(fixture.nativeElement.querySelectorAll('app-line-card')).toHaveLength(4);
    fixture.componentInstance.filterTerm.set('mariana');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-line-card')).toHaveLength(1);
    expect(fixture.componentInstance.visibleLines()[0]?.name).toBe('Vila Mariana');
    expect(
      fixture.nativeElement.querySelector('.compact-details')?.getAttribute('aria-label'),
    ).toContain('Vila Mariana');
    expect(busLines.getAll).toHaveBeenCalledTimes(1);
    fixture.componentInstance.filterTerm.set('inexistente');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma linha corresponde ao filtro');
  });

  it.each([3, 20, 30])(
    'renders %s real-source fixture records in one keyboard-accessible feed',
    (count) => {
      const records = Array.from({ length: count }, (_, index) => ({
        ...line,
        id: index + 1,
        database_id: index + 1,
        sptrans_id: 1000 + index,
      }));
      busLines.getAll.mockReturnValue(of(records));
      const fixture = render();
      const host: HTMLElement = fixture.nativeElement;
      const feed = host.querySelector<HTMLElement>('.home-line-list');
      expect(feed?.getAttribute('tabindex')).toBe('0');
      expect(feed?.getAttribute('aria-labelledby')).toBe('home-lines-title');
      expect(feed?.querySelectorAll('app-line-card')).toHaveLength(count);
      expect(host.querySelector('#home-lines-title')?.textContent).toContain(`• ${count}`);
      expect(fixture.componentInstance.mapLines()).toHaveLength(3);
      expect(realtime.getBuses).toHaveBeenCalledTimes(3);
      expect(busLines.getAll).toHaveBeenCalledOnce();
      const requests = realtime.getBuses.mock.calls.length;
      feed?.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();
      expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    },
  );

  it('preserves feed DOM, card identity and scrollTop through vehicle and collection updates', () => {
    const records = Array.from({ length: 20 }, (_, index) => ({
      ...line,
      id: index + 1,
      database_id: index + 1,
    }));
    busLines.getAll.mockReturnValue(of(records));
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const feed = host.querySelector<HTMLElement>('.home-line-list');
    if (!feed) throw new Error('Missing feed');
    const card = feed.querySelector('app-line-card');
    feed.scrollTop = 180;
    fixture.componentInstance.availableVehicles.positions.set(
      new Map<number, RealTimeBus[]>([
        [
          1,
          [
            {
              prefix: 'fixture-live',
              lat: -23.55,
              lng: -46.63,
              accessible: false,
              status: 'moving',
            },
          ],
        ],
      ]),
    );
    fixture.detectChanges();
    fixture.componentInstance.lines.set(
      records.map((record) => ({ ...record, name: 'Nome atualizado' })),
    );
    fixture.detectChanges();
    expect(host.querySelector('.home-line-list')).toBe(feed);
    expect(feed.querySelector('app-line-card')).toBe(card);
    expect(feed.scrollTop).toBe(180);
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(host.textContent).not.toMatch(
      /Percurso GTFS indisponível|publicação ativa|vínculo confirmado|Atualização a cada|horário da posição no marcador/i,
    );
    expect(host.querySelector('.home-line-map-status')).toBeNull();
    const lineMap = fixture.componentInstance.lineMap;
    expect(lineMap.journeyState()).toBe('unavailable');
    expect(lineMap.journeyMessage()).toBe(
      'Nenhum percurso GTFS operacional confirmado para esta linha.',
    );
    expect(host.querySelector('app-map')).not.toBeNull();
  });

  it('deduplicates operational records without merging opposite directions with the same code', () => {
    busLines.getAll.mockReturnValue(
      of([line, { ...line }, { ...line, id: 8, database_id: 8, direction: 2 }]),
    );
    const fixture = render();
    expect(fixture.componentInstance.visibleLines()).toHaveLength(2);
    expect(fixture.nativeElement.querySelectorAll('app-line-card')).toHaveLength(2);
  });

  it('shows loading, error and retry instead of substituting demo lines', () => {
    const response = new Subject<never>();
    busLines.getAll.mockReturnValue(response);
    const fixture = render();
    expect(fixture.nativeElement.textContent).toContain('Buscando linhas');
    response.error(new Error('offline'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Não foi possível',
    );
    expect(fixture.nativeElement.querySelector('app-line-card')).toBeNull();
    busLines.getAll.mockReturnValue(of([line]));
    fixture.nativeElement.querySelector('[role="alert"] button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-line-card')).not.toBeNull();
  });

  it('provides a real empty state', () => {
    busLines.getAll.mockReturnValue(of([]));
    const fixture = render();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma linha disponível');
    expect(fixture.nativeElement.querySelector('a[href="/preview/home"]')).toBeNull();
  });

  it('opens nearby stops from the Home action and passes the origin address', () => {
    const fixture = render();
    fixture.componentInstance.fromTerm = '  Terminal Lapa  ';
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.journey-actions button').click();
    expect(navigate).toHaveBeenCalledWith(['/stops'], {
      queryParams: { address: 'Terminal Lapa' },
    });
  });

  it('passes the journey to the existing search route', () => {
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.fromTerm = '  Terminal Lapa  ';
    fixture.componentInstance.toTerm = 'Praça da Sé';
    fixture.componentInstance.search();
    expect(navigate).toHaveBeenCalledWith(['/search'], {
      queryParams: { from: 'Terminal Lapa', to: 'Praça da Sé' },
    });
  });

  it('uses the internal ID for details and the official favorite resolver for additions', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.viewDetails(line);
    expect(navigate).toHaveBeenCalledWith(['/lines', 7]);
    component.toggleFavorite(line);
    expect(favorites.addFavorite).toHaveBeenCalledWith(line);
    expect(component.isFavorite(line)).toBe(true);
    component.toggleFavorite(line);
    expect(navigate).toHaveBeenLastCalledWith(['/favorites']);
    expect(favorites.addFavorite).toHaveBeenCalledTimes(1);
  });

  it('does not guess an internal ID for a line known only by SPTrans', () => {
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.viewDetails({ ...line, database_id: null, id: 33624 });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('disables favorite changes when their state could not be loaded', () => {
    favorites.getFavorites.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = render();
    fixture.componentInstance.toggleFavorite(line);
    expect(favorites.addFavorite).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Favoritos indisponíveis');
  });

  it('requires an origin before asking the nearby API', () => {
    const fixture = render();
    fixture.componentInstance.loadNearby();
    expect(busLines.findNearby).not.toHaveBeenCalled();
    expect(fixture.componentInstance.locationMessage()).toContain('endereço');
  });

  it('cancels the previous line request when switching to nearby results', () => {
    const previous = new Subject<never>();
    busLines.getAll.mockReturnValue(previous);
    busLines.findNearby.mockReturnValue(of({ origin: { address: 'Lapa' }, lines: [] }));
    const fixture = render();
    expect(previous.observed).toBe(true);
    fixture.componentInstance.fromTerm = 'Lapa';
    fixture.componentInstance.loadNearby();
    expect(previous.observed).toBe(false);
    expect(fixture.componentInstance.nearby()).toBe(true);
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('uses real nearby results without fabricating distances or arrival predictions', () => {
    busLines.findNearby.mockReturnValue(
      of({ origin: { address: 'Lapa', lat: -23.5, lng: -46.7 }, lines: [line] }),
    );
    const fixture = render();
    fixture.componentInstance.fromTerm = 'Lapa';
    fixture.componentInstance.loadNearby();
    fixture.detectChanges();
    expect(busLines.findNearby).toHaveBeenCalledWith('Lapa');
    expect(fixture.componentInstance.nearby()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Linhas próximas');
  });

  it('reuses geolocation and reverse geocoding before centering on the nearby origin', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const getCurrentPosition = vi.fn(
      (
        success: (position: {
          coords: { latitude: number; longitude: number; accuracy: number };
        }) => void,
      ) => success({ coords: { latitude: -23.52, longitude: -46.64, accuracy: 20 } }),
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    busLines.reverseGeocode.mockReturnValueOnce(of('Origem GPS'));
    busLines.findNearby.mockReturnValueOnce(
      of({ origin: { address: 'Origem GPS', lat: -23.52, lng: -46.64 }, lines: [line] }),
    );
    try {
      const fixture = render();
      expect(getCurrentPosition).not.toHaveBeenCalled();
      fixture.componentInstance.useCurrentLocation();
      fixture.detectChanges();
      expect(getCurrentPosition).toHaveBeenCalledOnce();
      expect(busLines.reverseGeocode).toHaveBeenCalledWith(-23.52, -46.64);
      expect(busLines.findNearby).toHaveBeenCalledWith('Origem GPS');
      expect(fixture.componentInstance.fromTerm).toBe('Origem GPS');
      expect(fixture.componentInstance.locating()).toBe(false);
      expect(fixture.componentInstance.mapOrigin()?.point).toEqual({ lat: -23.52, lng: -46.64 });
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });

  it('submits both address fields through the existing search action', async () => {
    const fixture = render();
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const origin = host.querySelector<HTMLInputElement>('#home-origin');
    const destination = host.querySelector<HTMLInputElement>('#home-destination');
    if (!origin || !destination) throw new Error('Missing address fields');
    origin.value = '  Origem digitada  ';
    origin.dispatchEvent(new Event('input', { bubbles: true }));
    destination.value = 'Destino digitado';
    destination.dispatchEvent(new Event('input', { bubbles: true }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    host
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(navigate).toHaveBeenCalledWith(['/search'], {
      queryParams: { from: 'Origem digitada', to: 'Destino digitado' },
    });
  });

  it('keeps GPS and map instances stable while changing radius, data and manual recentering', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    // Exercise the separate regional-source fallback without an operational selection.
    component.lines.set([]);
    const point = { lat: -23.52, lng: -46.64 };
    component.gpsFix.set({ point, accuracyMeters: 20 });
    component.mapOrigin.set({ address: 'Sua localização aproximada', point });
    component.mapUserPoint.set(point);
    fixture.detectChanges();
    const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
    const userPoint = map.userPoint();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.home-vehicle-status')?.textContent).toContain('indisponíveis');
    expect(host.querySelector('.home-lines .home-vehicle-status')).not.toBeNull();
    expect(host.querySelector('.home-user p')?.textContent).toContain('Localização aproximada');
    expect(component.vehicleRadius()).toBe(1000);
    const inside = {
      prefix: 'fixture-inside',
      ...point,
      status: 'moving' as const,
      accessible: false,
    };
    const outside = { ...inside, prefix: 'fixture-outside', lat: point.lat + 0.006 };
    component.regionalVehicles.set({ status: 'available', vehicles: [inside, outside] });
    fixture.detectChanges();
    expect(map.buses()).toEqual([inside, outside]);
    component.vehicleRadius.set(500);
    fixture.detectChanges();
    expect(map.buses()).toEqual([inside]);
    expect(map.userPoint()).toBe(userPoint);
    component.regionalVehicles.set({
      status: 'available',
      vehicles: [{ ...inside, lat: point.lat + 0.001 }],
    });
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub)).toBe(
      map,
    );
    expect(map.userPoint()).toBe(userPoint);
    component.recenterLocation();
    fixture.detectChanges();
    expect(map.userPoint()).toEqual(point);
    expect(map.userPoint()).not.toBe(userPoint);
    expect(busLines.getAll).toHaveBeenCalledOnce();
    expect(busLines.findNearby).not.toHaveBeenCalled();
    expect(busLines.reverseGeocode).not.toHaveBeenCalled();
    component.regionalVehicles.set({ status: 'available', vehicles: [] });
    fixture.detectChanges();
    expect(host.querySelector('.home-vehicle-status')?.textContent).toContain('Nenhum ônibus');
    expect(host.querySelector('.home-vehicle-status')?.textContent).not.toContain('indisponíveis');
  });

  it('rejects invalid browser coordinates without geocoding or setting a location', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (
          success: (position: {
            coords: { latitude: number; longitude: number; accuracy: number };
          }) => void,
        ) => success({ coords: { latitude: 95, longitude: -46.6, accuracy: 20 } }),
      },
    });
    try {
      const fixture = render();
      fixture.componentInstance.useCurrentLocation();
      expect(fixture.componentInstance.gpsFix()).toBeNull();
      expect(fixture.componentInstance.locating()).toBe(false);
      expect(fixture.componentInstance.locationMessage()).toContain('inválidas');
      expect(busLines.reverseGeocode).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });

  it('handles denied geolocation with a manual-address alternative', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_success: unknown, fail: (error: { code: number }) => void) =>
          fail({ code: 1 }),
      },
    });
    try {
      const fixture = render();
      fixture.componentInstance.useCurrentLocation();
      expect(fixture.componentInstance.locating()).toBe(false);
      expect(fixture.componentInstance.locationMessage()).toContain('não autorizada');
      fixture.detectChanges();
      const map = fixture.debugElement.query(By.directive(HomeMapStub)).injector.get(HomeMapStub);
      expect(map.height()).toBe(fixture.componentInstance.homeMapHeight);
      expect(fixture.nativeElement.querySelector('.home-map-canvas app-map')).not.toBeNull();
      expect(busLines.reverseGeocode).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });
});
