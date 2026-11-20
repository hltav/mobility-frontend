import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { RealtimeService } from '../../core/services/real-time.service';
import { MapComponent } from '../../shared/components/map/map.component';
import { TEST_LINES } from '../../../testing/fixtures/transit.fixture';
import { RealTimeBusSchema } from '../../core/schemas/real-timeBus.schema';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';
import {
  OperationalJourneyPatternsResponseSchema,
  PreviewJourneyPatternsResponseSchema,
} from '../../core/schemas/journey-pattern.schema';
import {
  JOURNEY_PREVIEW_CONFIG,
  JourneyPatternsService,
} from '../../core/services/journey-patterns.service';
import {
  localRoute971Fixture,
  operationalJourneyFixture,
} from '../../../testing/fixtures/journey-pattern.fixture';
import { LineDetailsComponent } from './line-details.component';
import { StopProgressService } from '../../core/services/stop-progress.service';
import {
  projectedStopProgressFixture,
  stopProgressFixture,
} from '../../../testing/fixtures/stop-progress.fixture';
import { StopProgressResponseSchema } from '../../core/schemas/stop-progress.schema';

@Component({ selector: 'app-map', standalone: true, template: '' })
class StubMap {
  height = input<number | string>(400);
  compact = input(false);
  adaptiveBusMarkers = input(false);
  fitKey = input<string | number | null>(null);
  popupLine = input<BusLine | null>(null);
  busPopupVariant = input<'default' | 'line-details'>('default');
  busProgress = input<unknown>(null);
  selectedBusPrefix = input<string | null | undefined>(undefined);
  selectedBusChange = output<string | null>();
  journeyMode = input(false);
  journeyPattern = input<JourneyPattern | null>(null);
  buses = input<unknown[]>([]);
  routePoints = input<unknown[]>([]);
  userPoint = input<unknown>(null);
  focusedPoint = input<unknown>(null);
  centerLat = input(0);
  centerLng = input(0);
}

describe('Automatic official line journeys', () => {
  const lines = { getById: vi.fn(), getStops: vi.fn(), getRoutePath: vi.fn() };
  const favorites = { getFavorites: vi.fn(), addFavorite: vi.fn(), removeFavorite: vi.fn() };
  const realtime = { getBuses: vi.fn() };
  const gtfs = { getPreview: vi.fn(), getOperational: vi.fn() };
  const stopProgress = { getPreview: vi.fn(), getOperational: vi.fn() };
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  function operational(id: number, feed = 1) {
    const raw = localRoute971Fixture();
    return OperationalJourneyPatternsResponseSchema.parse({
      data: {
        contract_version: 1,
        line: { id, code: 'fixture', sptrans_line_id: 999, sptrans_direction: 1 },
        status: 'available',
        reason: null,
        patterns: raw.data.patterns.map((pattern) => ({
          ...pattern,
          feed_version_id: feed,
          official: true,
          publication_status: 'active',
          matching_status: 'confirmed',
        })),
      },
    });
  }
  beforeEach(() => {
    vi.clearAllMocks();
    const emptyProgress = {
      data: {
        contract_version: 1,
        mode: 'operational',
        source: 'processor_snapshot',
        status: 'unavailable',
        reason: 'no_eligible_pattern',
        vehicles: [],
      },
    };
    stopProgress.getOperational.mockReturnValue(of(emptyProgress));
    stopProgress.getPreview.mockReturnValue(
      of({ data: { ...emptyProgress.data, mode: 'preview' } }),
    );
    lines.getById.mockImplementation((id: number) => of({ ...TEST_LINES[0], id, database_id: id }));
    favorites.getFavorites.mockReturnValue(of([]));
    favorites.addFavorite.mockReturnValue(of({}));
    favorites.removeFavorite.mockReturnValue(of({}));
    realtime.getBuses.mockReturnValue(of(TEST_LINES[0].buses));
    gtfs.getPreview.mockReturnValue(
      of(PreviewJourneyPatternsResponseSchema.parse(localRoute971Fixture())),
    );
    gtfs.getOperational.mockImplementation((id: number) => of(operational(id)));
  });
  function render(gtfsPreviewEnabled = false, production = false, id = 146) {
    params = new BehaviorSubject(convertToParamMap({ id: String(id) }));
    TestBed.configureTestingModule({
      imports: [LineDetailsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: params.asObservable(), snapshot: { paramMap: params.value } },
        },
        { provide: BusLinesService, useValue: lines },
        { provide: FavoritesService, useValue: favorites },
        { provide: RealtimeService, useValue: realtime },
        { provide: JourneyPatternsService, useValue: gtfs },
        { provide: StopProgressService, useValue: stopProgress },
        { provide: JOURNEY_PREVIEW_CONFIG, useValue: { production, gtfsPreviewEnabled } },
      ],
    });
    TestBed.overrideComponent(LineDetailsComponent, {
      remove: { imports: [MapComponent] },
      add: { imports: [StubMap] },
    });
    const fixture = TestBed.createComponent(LineDetailsComponent);
    fixture.detectChanges();
    return fixture;
  }
  it('loads automatically using the operational request identity without technical forms or OSRM', () => {
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-theme-switcher')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Voltar para busca"]')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[aria-label="Informações sobre os dados"]'),
    ).not.toBeNull();
    expect(gtfs.getOperational).toHaveBeenCalledWith(146);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('app-gtfs-preview-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('#gtfs-feed')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('CALLAO');
    expect(fixture.nativeElement.querySelector('.gtfs-stops-section')).toBeNull();
    expect(fixture.nativeElement.querySelector('#bus-journey-context')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Selecione um ônibus no mapa');
    expect(fixture.componentInstance.previewPattern()?.stops).toHaveLength(19);
    expect(fixture.nativeElement.querySelectorAll('.vehicle-card')).toHaveLength(4);
    expect(lines.getStops).not.toHaveBeenCalled();
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });
  it.each([1, 2])(
    'uses explicit local route lookup for line %s and switches synchronized patterns',
    (id) => {
      const fixture = render(true, false, id);
      const component = fixture.componentInstance;
      component.selectBus(component.validBuses()[0].prefix);
      fixture.detectChanges();
      expect(gtfs.getPreview).toHaveBeenCalledWith(1, 971);
      expect(gtfs.getOperational).not.toHaveBeenCalled();
      expect(component.journeys.source()).toBe('local-preview');
      expect(fixture.nativeElement.textContent).not.toMatch(
        /GTFS|prévia|preview|feed|patternId|routeId|desenvolvimento/i,
      );
      for (const [patternId, stops, points] of [
        [1655, 19, 170],
        [1656, 17, 197],
      ]) {
        const pattern = component.journeys.patterns().find((item) => item.pattern_id === patternId);
        if (!pattern) throw new Error('Missing expected pattern');
        const host: HTMLElement = fixture.nativeElement;
        const option = Array.from(host.querySelectorAll<HTMLButtonElement>('.journey-option')).find(
          (button) => button.value === component.journeys.key(pattern),
        );
        expect(option).toBeDefined();
        option?.click();
        fixture.detectChanges();
        expect(option?.getAttribute('aria-pressed')).toBe('true');
        expect(host.querySelectorAll('.journey-option[aria-pressed="true"]')).toHaveLength(1);
        expect(component.previewPattern()).toBe(pattern);
        expect(pattern.geometry?.coordinates).toHaveLength(points);
        expect(fixture.nativeElement.querySelectorAll('.gtfs-pattern-stops li')).toHaveLength(
          stops,
        );
        expect(fixture.nativeElement.querySelector('.stops-timeline')).toBeNull();
        const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
        expect(map.journeyPattern()).toBe(pattern);
        expect(map.routePoints()).toEqual([]);
      }
      expect(lines.getRoutePath).not.toHaveBeenCalled();
    },
  );
  it('renders the compact header with real data and no fabricated interval or fare', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.line-code strong')?.textContent).toBe(TEST_LINES[0].code);
    expect(host.querySelector('h1')?.textContent).toBe(TEST_LINES[0].name);
    expect(host.querySelector('h1')?.getAttribute('title')).toBe(TEST_LINES[0].name);
    expect(host.querySelector('.active-badge')?.textContent).toContain(
      String(component.validBuses().length),
    );
    expect(host.querySelector('.line-interval')?.textContent).toBe('Intervalo —');
    expect(host.querySelector('.line-interval')?.getAttribute('title')).toBe(
      'Intervalo operacional não informado',
    );
    expect(host.querySelector('.details-hero')?.textContent).not.toMatch(
      /Ao vivo|R\$|~\d|\d+ min/i,
    );
    const info = host.querySelector<HTMLButtonElement>('[aria-label="Informações sobre os dados"]');
    info?.click();
    fixture.detectChanges();
    expect(info?.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('#line-info')?.textContent).toContain('A hora da consulta');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    host.querySelector<HTMLButtonElement>('[aria-label="Voltar para busca"]')?.click();
    expect(navigate).toHaveBeenCalledWith(['/search']);
    host.querySelector<HTMLButtonElement>('[aria-label="Favoritar linha"]')?.click();
    fixture.detectChanges();
    expect(favorites.addFavorite).toHaveBeenCalledWith(expect.objectContaining({ id: 146 }));
    expect(host.querySelector('[aria-label="Abrir favoritos"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(host.querySelector('app-theme-switcher')).toBeNull();
  });

  it('keeps full long names accessible while inheriting light, dark and system themes', () => {
    const name = 'Nome oficial longo da linha com origem e destino completos '.repeat(3);
    lines.getById.mockReturnValueOnce(of({ ...TEST_LINES[0], name }));
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const preference = component.theme.theme();
    const stored = localStorage.getItem('mobility-theme');
    try {
      for (const mode of ['light', 'dark', 'system'] as const) {
        component.theme.set(mode);
        fixture.detectChanges();
        expect(host.querySelector('h1')?.getAttribute('title')).toBe(name);
        expect(host.querySelector('h1')?.textContent).toBe(name);
        expect(host.querySelector('.line-details')?.classList.contains('details-light')).toBe(
          !component.theme.isDark(),
        );
        expect(host.querySelector('app-theme-switcher')).toBeNull();
        expect(host.querySelectorAll('.journey-option[aria-pressed="true"]')).toHaveLength(1);
      }
    } finally {
      component.theme.set(preference);
      if (stored === null) localStorage.removeItem('mobility-theme');
      else localStorage.setItem('mobility-theme', stored);
      fixture.detectChanges();
    }
  });

  it('shows truthful query states without claiming that stale telemetry is live', () => {
    realtime.getBuses.mockReturnValueOnce(throwError(() => new Error('offline')));
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.line-updated')?.textContent).toContain('Atualização indisponível');
    component.loadBuses(146);
    fixture.detectChanges();
    expect(host.querySelector('.line-updated')?.textContent).toContain('Última consulta');
    component.buses.set(
      component.buses().map((bus) => ({ ...bus, observed_at: '2000-01-01T00:00:00Z' })),
    );
    fixture.detectChanges();
    expect(host.querySelector('.line-updated')?.textContent).not.toMatch(/Ao vivo/i);
    component.isLoadingBuses.set(true);
    fixture.detectChanges();
    expect(host.querySelector('.line-updated')?.textContent).toContain('Consultando posições');
  });

  it.each([0, 1, 2, 5])('renders every real journey option for %s patterns', (count) => {
    const response = operational(146);
    const first = response.data.patterns[0];
    const patterns = Array.from({ length: count }, (_, index) => ({
      ...first,
      pattern_id: first.pattern_id + index,
      variant_id: first.variant_id + index,
      headsign: `Test journey ${index + 1}`,
    }));
    gtfs.getOperational.mockReturnValueOnce(
      of({
        data: {
          ...response.data,
          status: count ? 'available' : 'unavailable',
          reason: count ? null : 'no_active_confirmed_pattern',
          patterns,
        },
      }),
    );
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const options = host.querySelectorAll<HTMLButtonElement>('.journey-option');
    expect(options).toHaveLength(count);
    expect(host.querySelector('.journey-picker select')).toBeNull();
    expect(host.querySelector('.journey-picker')?.getAttribute('role') ?? null).toBe(
      count ? 'group' : null,
    );
    if (count) {
      expect(options[0].getAttribute('aria-pressed')).toBe('true');
      expect(options[count - 1].textContent?.trim()).toBe(`Test journey ${count}`);
      options[count - 1].click();
      fixture.detectChanges();
      expect(component.previewPattern()?.pattern_id).toBe(patterns[count - 1].pattern_id);
      expect(options[count - 1].value).toBe(component.journeys.key(patterns[count - 1]));
      const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
      expect(map.journeyPattern()).toBe(component.previewPattern());
      expect(map.routePoints()).toEqual([]);
      expect(host.querySelector('.journey-picker')?.textContent).not.toMatch(
        /Ida|Volta|direção 0|direção 1/i,
      );
    }
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });

  it('never activates local preview in production or for another line', () => {
    render(true, true, 1);
    expect(gtfs.getOperational).toHaveBeenCalledWith(1);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 500])('preserves HTTP %s without preview or OSRM fallback', (status) => {
    gtfs.getOperational.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    const component = render(true, false, 146).componentInstance;
    expect(component.journeys.state()).toBe('error');
    expect(component.journeys.message()).toContain(String(status));
    expect(component.previewPattern()).toBeNull();
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });
  it('cancels obsolete responses when the route line changes', () => {
    const previous = new Subject<ReturnType<typeof operational>>();
    gtfs.getOperational.mockReturnValueOnce(previous).mockReturnValueOnce(of(operational(2, 2)));
    const fixture = render(false, false, 1);
    expect(previous.observed).toBe(true);
    params.next(convertToParamMap({ id: '2' }));
    fixture.detectChanges();
    expect(previous.observed).toBe(false);
    previous.next(operational(1));
    expect(fixture.componentInstance.previewPattern()?.feed_version_id).toBe(2);
    expect(fixture.componentInstance.line()?.database_id).toBe(2);
  });
  it('shows unavailable and missing geometry without inventing a route', () => {
    const response = operational(146);
    gtfs.getOperational.mockReturnValueOnce(
      of({
        data: {
          ...response.data,
          status: 'unavailable',
          reason: 'no_active_confirmed_pattern',
          patterns: [],
        },
      }),
    );
    const fixture = render();
    expect(fixture.componentInstance.journeys.state()).toBe('unavailable');
    expect(fixture.componentInstance.previewPattern()).toBeNull();
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });
  it('uses compact markers in the card and general markers in the expanded map', () => {
    const fixture = render();
    const compactMap = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(compactMap.compact()).toBe(true);
    expect(compactMap.adaptiveBusMarkers()).toBe(true);
    expect(compactMap.fitKey()).toBe(TEST_LINES[0].database_id);
    expect(compactMap.popupLine()).toBe(fixture.componentInstance.popupLine());
    expect(compactMap.popupLine()?.code).toBe(TEST_LINES[0].code);
    fixture.componentInstance.mapExpanded.set(true);
    fixture.detectChanges();
    const maps = fixture.debugElement.queryAll(By.directive(StubMap));
    expect(maps).toHaveLength(2);
    const expandedMap = maps[1].injector.get(StubMap);
    expect(expandedMap.compact()).toBe(false);
    expect(expandedMap.adaptiveBusMarkers()).toBe(true);
    expect(expandedMap.fitKey()).toBe(TEST_LINES[0].database_id);
    expect(expandedMap.popupLine()).toBe(compactMap.popupLine());
  });

  it('synchronizes a vehicle selected from the list, either map and the journey context', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const first = component.validBuses()[0];
    const second = component.validBuses()[1];
    host.querySelector<HTMLButtonElement>('.vehicle-card')?.click();
    fixture.detectChanges();
    expect(component.selectedBus()?.prefix).toBe(first.prefix);
    expect(host.querySelector('.vehicle-card.is-selected')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(first.prefix);
    expect(host.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(true);
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada não identificada',
    );
    component.mapExpanded.set(true);
    fixture.detectChanges();
    let maps = fixture.debugElement
      .queryAll(By.directive(StubMap))
      .map((map) => map.injector.get(StubMap));
    expect(maps.map((map) => map.selectedBusPrefix())).toEqual([first.prefix, first.prefix]);
    maps[1].selectedBusChange.emit(second.prefix);
    fixture.detectChanges();
    expect(component.selectedBus()?.prefix).toBe(second.prefix);
    expect(host.querySelectorAll('.vehicle-card.is-selected')).toHaveLength(1);
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(second.prefix);
    maps = fixture.debugElement
      .queryAll(By.directive(StubMap))
      .map((map) => map.injector.get(StubMap));
    maps[0].selectedBusChange.emit(first.prefix);
    fixture.detectChanges();
    expect(maps[1].selectedBusPrefix()).toBe(first.prefix);
    host.querySelector<HTMLButtonElement>('.clear-bus-selection')?.click();
    fixture.detectChanges();
    expect(component.selectedBus()).toBeNull();
    expect(maps.map((map) => map.selectedBusPrefix())).toEqual([null, null]);
    expect(host.querySelectorAll('.vehicle-card.is-selected')).toHaveLength(0);
    expect(host.querySelector('.gtfs-stops-section')).toBeNull();
  });

  it('reveals the expanded journey from a marker and hides it on map deselection', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(host.querySelector('.gtfs-stops-section')).toBeNull();
    map.selectedBusChange.emit(component.validBuses()[0].prefix);
    fixture.detectChanges();
    expect(host.querySelector('.gtfs-stops-section')).not.toBeNull();
    expect(host.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(true);
    expect(host.querySelector('#bus-journey-context strong')?.textContent).toBe(
      'Prefixo ' + component.selectedBus()?.prefix,
    );
    expect(host.querySelector('.line-code strong')?.textContent).toBe(TEST_LINES[0].code);
    expect(host.querySelector('h1')?.textContent).toBe(TEST_LINES[0].name);
    const summary = host.querySelector<HTMLElement>('.journey-dropdown > summary');
    summary?.click();
    expect(host.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(false);
    realtime.getBuses.mockReturnValueOnce(
      of(component.buses().map((bus) => ({ ...bus, lat: bus.lat + 0.00001 }))),
    );
    component.loadBuses(146);
    fixture.detectChanges();
    expect(host.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(false);
    map.selectedBusChange.emit(null);
    fixture.detectChanges();
    expect(host.querySelector('.gtfs-stops-section')).toBeNull();
    expect(host.querySelector('#bus-journey-context')).toBeNull();
  });

  it('keeps a horizontal carousel and stable vehicle nodes and scroll position across GPS updates', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const list = host.querySelector<HTMLElement>('.vehicle-list');
    const card = host.querySelector<HTMLButtonElement>('.vehicle-card');
    expect(list?.getAttribute('tabindex')).toBe('0');
    expect(host.querySelectorAll('.vehicle-card')).toHaveLength(4);
    expect(host.querySelector('app-vehicle-telemetry')).toBeNull();
    for (const value of host.querySelectorAll('.vehicle-card .vehicle-eta'))
      expect(value.textContent).toBe('— min');
    if (list) list.scrollLeft = 80;
    card?.click();
    fixture.detectChanges();
    const selected = component.selectedBus()?.prefix;
    realtime.getBuses.mockReturnValueOnce(
      of(component.buses().map((bus) => ({ ...bus, lat: bus.lat + 0.0001 }))),
    );
    component.loadBuses(146);
    fixture.detectChanges();
    expect(component.selectedBus()?.prefix).toBe(selected);
    expect(host.querySelector('.vehicle-list')).toBe(list);
    expect(host.querySelector('.vehicle-card')).toBe(card);
    expect(list?.scrollLeft).toBe(80);
    expect(card?.getAttribute('aria-pressed')).toBe('true');
    expect(realtime.getBuses).toHaveBeenCalledTimes(2);
    expect(gtfs.getOperational).toHaveBeenCalledTimes(1);
    card?.click();
    fixture.detectChanges();
    expect(host.querySelector('app-vehicle-telemetry')).toBeNull();
    expect(component.selectedBus()).toBeNull();
  });

  it('shows an honest empty carousel without creating telemetry or selecting a vehicle', () => {
    realtime.getBuses.mockReturnValueOnce(of([]));
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.vehicle-card')).toHaveLength(0);
    expect(host.textContent).toContain('Nenhum veículo localizado no momento.');
    expect(host.querySelector('app-vehicle-telemetry')).toBeNull();
    expect(fixture.componentInstance.selectedBus()).toBeNull();
  });

  it('uses actual selected telemetry, pt-BR metres and unknown ETA without inferring motion from GPS', () => {
    const bus = RealTimeBusSchema.parse({
      prefix: 'unit-gps-only',
      lat: -23.55,
      lng: -46.63,
      observed_at: new Date().toISOString(),
    });
    realtime.getBuses.mockReturnValueOnce(of([bus]));
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    map.selectedBusChange.emit(bus.prefix);
    fixture.detectChanges();
    expect(host.querySelector('.vehicle-card')?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain('Localizado');
    expect(host.querySelector('#bus-journey-context')?.textContent).not.toContain('Em movimento');
    const pattern = component.previewPattern();
    if (!pattern) throw new Error('Missing pattern');
    const stop = pattern.stops[1];
    const raw = stopProgressFixture(146);
    const row = raw.data.vehicles[0];
    component.stopProgress.vehicles.set(
      StopProgressResponseSchema.parse({
        data: {
          ...raw.data,
          vehicles: [
            {
              ...row,
              vehicle_prefix: bus.prefix,
              observed_at: bus.observed_at,
              pattern_id: pattern.pattern_id,
              feed_version_id: pattern.feed_version_id,
              remaining_distance_m: 1146.8,
              match_status: 'provisional',
              next_stop: { ...row.next_stop, id: stop.id, pattern_sequence: stop.pattern_sequence },
            },
          ],
        },
      }).data.vehicles,
    );
    fixture.detectChanges();
    expect(host.querySelector('#bus-journey-context .telemetry-distance')?.textContent).toBe(
      '1.147 m',
    );
    expect(
      host.querySelector('#bus-journey-context .telemetry-distance')?.getAttribute('aria-label'),
    ).toBe('Distância estimada: 1.147 m');
    expect(host.querySelector('#bus-journey-context time')?.getAttribute('datetime')).toBe(
      bus.observed_at,
    );
    expect(host.querySelector('#bus-journey-context .telemetry-metrics strong')?.textContent).toBe(
      '— min',
    );
    expect(
      host
        .querySelector('#bus-journey-context .telemetry-metrics strong')
        ?.getAttribute('aria-label'),
    ).toBe('Previsão de chegada indisponível');
    expect(component.progressPresentation().confirmed).toBe(false);
    component.stopProgress.loading.set(true);
    fixture.detectChanges();
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Atualizando percurso',
    );
    component.stopProgress.loading.set(false);
    component.stopProgress.error.set(403);
    component.stopProgress.vehicles.set([]);
    fixture.detectChanges();
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain('Sem autorização');
    expect(host.querySelector('#bus-journey-context .telemetry-distance')).toBeNull();
    expect(host.querySelector('.journey-dropdown')).not.toBeNull();
  });

  it('shows candidate progress for the same selected bus from the list or map without extra per-bus calls', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const bus = component.validBuses()[0];
    const pattern = component.previewPattern();
    if (!pattern) throw new Error('Missing pattern');
    const row = stopProgressFixture(146).data.vehicles[0];
    const stop = pattern.stops[1];
    stopProgress.getOperational.mockReturnValue(
      of(
        StopProgressResponseSchema.parse({
          data: {
            ...stopProgressFixture(146).data,
            vehicles: [
              {
                ...row,
                vehicle_prefix: bus.prefix,
                observed_at: new Date().toISOString(),
                feed_version_id: pattern.feed_version_id,
                pattern_id: pattern.pattern_id,
                next_stop: {
                  ...row.next_stop,
                  id: stop.id,
                  pattern_sequence: stop.pattern_sequence,
                },
              },
            ],
          },
        }),
      ),
    );
    host.querySelector<HTMLButtonElement>('.vehicle-card')?.click();
    fixture.detectChanges();
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada: ' + stop.name,
    );
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain('350 m');
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(pattern.stops.length - 1);
    expect(stopProgress.getOperational).toHaveBeenCalledTimes(1);
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    map.selectedBusChange.emit(component.validBuses()[1].prefix);
    fixture.detectChanges();
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada não identificada',
    );
    expect(stopProgress.getOperational).toHaveBeenCalledTimes(1);
    map.selectedBusChange.emit(bus.prefix);
    fixture.detectChanges();
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada: ' + stop.name,
    );
    expect(stopProgress.getOperational).toHaveBeenCalledTimes(1);
    realtime.getBuses.mockReturnValueOnce(of([{ ...bus, lat: bus.lat + 0.0001 }]));
    component.loadBuses(146);
    fixture.detectChanges();
    expect(component.selectedBus()?.lat).toBe(bus.lat + 0.0001);
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(pattern.stops.length - 1);
  });

  it('keeps prefix, map selection, next stop, upcoming metres and proportional progress connected', () => {
    const journeys = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture());
    const pattern = journeys.data.patterns[0];
    gtfs.getOperational.mockReturnValue(
      of({
        data: { ...journeys.data, line: { ...journeys.data.line, id: 146 } },
      }),
    );
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const [first, second] = component.validBuses();
    const raw = projectedStopProgressFixture();
    const observation = new Date().toISOString();
    const progress = StopProgressResponseSchema.parse({
      data: {
        ...raw.data,
        vehicles: [
          {
            ...raw.data.vehicles[0],
            operational_line_id: 146,
            vehicle_prefix: first.prefix,
            observed_at: observation,
            match_status: 'provisional',
            remaining_distance_m: 42.2,
            upcoming_stops: raw.data.vehicles[0].upcoming_stops.map((stop, index) => ({
              ...stop,
              distance_remaining_m: index ? 1635.6 : 42.2,
            })),
          },
        ],
      },
    });
    stopProgress.getOperational.mockReturnValue(of(progress));
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    map.selectedBusChange.emit(first.prefix);
    fixture.detectChanges();

    expect(component.selectedBusPrefix()).toBe(first.prefix);
    expect(component.selectedProgress()?.vehicle_prefix).toBe(first.prefix);
    expect(component.selectedProgress()?.operational_line_id).toBe(146);
    expect(map.selectedBusPrefix()).toBe(first.prefix);
    expect(map.journeyPattern()).toBe(component.previewPattern());
    expect(host.querySelector('.vehicle-card.is-selected .vehicle-prefix')?.textContent).toBe(
      first.prefix,
    );
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Prefixo ' + first.prefix,
    );
    expect(host.querySelector('.telemetry-next')?.textContent).toBe('Próxima parada: Middle');
    expect(host.querySelector('.telemetry-distance')?.textContent).toBe('42 m');
    expect(Array.from(host.querySelectorAll('.stop-distance'), (node) => node.textContent)).toEqual(
      ['42 m', '1.636 m'],
    );
    for (const distance of host.querySelectorAll('.stop-distance')) {
      expect(distance.nextElementSibling?.classList.contains('chevron')).toBe(true);
    }
    expect(
      parseFloat(host.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(30);
    expect(component.progressPresentation().confirmed).toBe(false);
    expect(pattern.stops).toHaveLength(3);

    const main = host.querySelector<HTMLDetailsElement>('.journey-dropdown');
    const stop = host.querySelector<HTMLDetailsElement>('.stop-dropdown');
    stop?.querySelector('summary')?.click();
    const refreshedAt = Date.parse(observation) + 10000;
    stopProgress.getOperational.mockReturnValueOnce(
      of({
        data: {
          ...progress.data,
          vehicles: progress.data.vehicles.map((row) => ({
            ...row,
            observed_at: new Date(refreshedAt).toISOString(),
            progress_fraction: 0.5,
            remaining_distance_m: 420,
            upcoming_stops: row.upcoming_stops?.map((upcoming, index) => ({
              ...upcoming,
              distance_remaining_m: index ? 953 : 420,
            })),
          })),
        },
      }),
    );
    realtime.getBuses.mockReturnValueOnce(of([{ ...first, lat: first.lat + 0.0001 }, second]));
    const clock = vi.spyOn(Date, 'now').mockReturnValue(refreshedAt);
    try {
      component.loadBuses(146);
      fixture.detectChanges();
    } finally {
      clock.mockRestore();
    }
    expect(component.selectedBus()?.prefix).toBe(first.prefix);
    expect(component.selectedBus()?.lat).toBe(first.lat + 0.0001);
    expect(map.selectedBusPrefix()).toBe(first.prefix);
    expect(host.querySelector('.journey-dropdown')).toBe(main);
    expect(stop?.open).toBe(true);
    expect(
      parseFloat(host.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(80);
    expect(Array.from(host.querySelectorAll('.stop-distance'), (node) => node.textContent)).toEqual(
      ['420 m', '953 m'],
    );
    const cards = host.querySelectorAll<HTMLButtonElement>('.vehicle-card');
    cards[1].click();
    fixture.detectChanges();
    expect(component.selectedBusPrefix()).toBe(second.prefix);
    expect(map.selectedBusPrefix()).toBe(second.prefix);
    expect(component.selectedProgress()).toBeNull();
    expect(host.querySelector('.telemetry-next')?.textContent).toBe(
      'Próxima parada não identificada',
    );
    expect(host.querySelector('.telemetry-distance')).toBeNull();
    expect(host.querySelector('.stop-distance')).toBeNull();
    expect(host.querySelector('.vehicle-projection')).toBeNull();

    cards[0].click();
    fixture.detectChanges();
    expect(host.querySelector('.journey-dropdown')).toBe(main);
    expect(stop?.open).toBe(true);
    expect(host.querySelector('.telemetry-distance')?.textContent).toBe('420 m');
    expect(host.querySelectorAll('.stop-distance')).toHaveLength(2);
    expect(stopProgress.getOperational).toHaveBeenCalledTimes(2);
    fixture.destroy();
  });

  it('preserves selection on GPS updates and pattern changes without claiming stop progress', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const bus = component.validBuses()[0];
    component.selectBus(bus.prefix);
    realtime.getBuses.mockReturnValueOnce(of([{ ...bus, lat: bus.lat + 0.001 }]));
    component.loadBuses(146);
    component.journeys.select(component.journeys.key(component.journeys.patterns()[1]));
    fixture.detectChanges();
    expect(component.selectedBus()?.prefix).toBe(bus.prefix);
    expect(component.selectedBus()?.lat).toBe(bus.lat + 0.001);
    const timeline: HTMLElement = fixture.nativeElement;
    expect(
      Array.from(timeline.querySelectorAll('.journey-stop-content h3'), (node) => node.textContent),
    ).toEqual(component.previewPattern()?.stops.map((stop) => stop.name));
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(17);
    expect(
      host.querySelectorAll(
        '.journey-timeline [aria-current], .journey-timeline .is-completed, .journey-timeline .is-current',
      ),
    ).toHaveLength(0);
    expect(host.querySelector('.journey-timeline')?.textContent).not.toMatch(
      /Próxima parada|Trecho atual|Trecho anterior/,
    );
    expect(host.querySelector('.journey-timeline')?.textContent).not.toMatch(/Parada \d+/);
    realtime.getBuses.mockReturnValueOnce(of([]));
    component.loadBuses(146);
    fixture.detectChanges();
    expect(component.selectedBusPrefix()).toBeNull();
    expect(host.querySelector('.clear-bus-selection')).toBeNull();
    expect(host.querySelector('.gtfs-stops-section')).toBeNull();
  });

  it('clears selection on line changes and ignores prefixes outside the visible vehicles', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    component.selectBus(component.validBuses()[0].prefix);
    params.next(convertToParamMap({ id: '15' }));
    fixture.detectChanges();
    expect(component.selectedBus()).toBeNull();
    expect(fixture.nativeElement.querySelector('.gtfs-stops-section')).toBeNull();
    component.selectBus('not-a-visible-vehicle');
    expect(component.selectedBusPrefix()).toBeNull();
  });

  it('keeps unconfirmed movement neutral and the header free of source metadata', () => {
    const fixture = render();
    const bus = RealTimeBusSchema.parse({ prefix: 'fixture', lat: -23.55, lng: -46.63 });
    expect(fixture.componentInstance.vehicleState(bus)).toBe('Localizado');
    expect(fixture.componentInstance.vehicleState({ ...bus, speed_kmh: 0 })).toBe('Parado');
    expect(fixture.componentInstance.vehicleState({ ...bus, speed_kmh: 12 })).toBe('Em movimento');
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.line-metadata')).toBeNull();
    expect(host.querySelector('.line-updated')?.textContent).toContain('Última consulta');
    expect(host.querySelector('.line-updated')?.textContent).toContain(
      fixture.componentInstance.lastQueryLabel(),
    );
    expect(host.querySelector('.route-source')).toBeNull();
  });

  it('uses the successful details request identity when the DTO omits its internal ID', () => {
    lines.getById.mockReturnValue(
      of({
        ...TEST_LINES[0],
        id: 9999,
        sptrans_id: 9999,
        database_id: null,
      }),
    );
    const fixture = render();
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(lines.getById).toHaveBeenCalledWith(146);
    expect(map.popupLine()?.database_id).toBe(146);
    expect(map.fitKey()).toBe(146);
    expect(map.popupLine()?.sptrans_id).toBe(9999);
    expect(fixture.componentInstance.line()?.database_id).toBeNull();
    expect(lines.getById).toHaveBeenCalledOnce();
  });
  it('does not associate conflicting internal line identities with the popup', () => {
    lines.getById.mockReturnValue(of({ ...TEST_LINES[0], database_id: 15 }));
    const fixture = render();
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(map.popupLine()).toBeNull();
    expect(map.fitKey()).toBeNull();
  });
  it('mantém favoritos isolados no teste e retorna à busca oficial', () => {
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.toggleFavorite();
    expect(favorites.addFavorite).toHaveBeenCalledWith(expect.objectContaining({ id: 146 }));
    fixture.componentInstance.toggleFavorite();
    expect(favorites.removeFavorite).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/favorites']);
    fixture.componentInstance.goBack();
    expect(navigate).toHaveBeenCalledWith(['/search']);
    expect(fixture.nativeElement.querySelector('.demo-badge')).toBeNull();
  });
  it('shows a failed positions query and recovers on retry', () => {
    realtime.getBuses.mockReturnValueOnce(throwError(() => new Error('offline')));
    const fixture = render();
    expect(fixture.componentInstance.busesError()).toBe(true);
    fixture.componentInstance.loadBuses(146);
    expect(fixture.componentInstance.busesError()).toBe(false);
    expect(fixture.componentInstance.buses()).toHaveLength(4);
  });
  it('shows errors when line details cannot be loaded', () => {
    lines.getById.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = render();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'Não foi possível carregar',
    );
  });
  it('continues polling after a failed refresh and recovers the vehicle list', () => {
    vi.useFakeTimers();
    try {
      realtime.getBuses
        .mockReturnValueOnce(of([]))
        .mockReturnValueOnce(throwError(() => new Error('offline')))
        .mockReturnValue(of(TEST_LINES[0].buses));
      const fixture = render();
      vi.advanceTimersByTime(10000);
      expect(fixture.componentInstance.busesError()).toBe(true);
      vi.advanceTimersByTime(10000);
      expect(fixture.componentInstance.busesError()).toBe(false);
      expect(fixture.componentInstance.buses()).toHaveLength(4);
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps valid vehicle coordinates when optional telemetry is incomplete', () => {
    const bus = RealTimeBusSchema.parse({
      prefix: '12345',
      lat: -23.55,
      lng: -46.63,
      speed_kmh: '24',
      observed_at: 'not-a-date',
      plate: null,
    });
    expect(bus.speed_kmh).toBe(24);
    expect(bus.lat).toBe(-23.55);
    expect(bus.observed_at).toBeUndefined();
  });

  it('releases polling when the page is destroyed', () => {
    vi.useFakeTimers();
    try {
      const fixture = render();
      fixture.destroy();
      const requests = realtime.getBuses.mock.calls.length;
      vi.advanceTimersByTime(20000);
      expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    } finally {
      vi.useRealTimers();
    }
  });
});
