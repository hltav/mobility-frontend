import { HttpErrorResponse } from '@angular/common/http';
import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, defer, of, Subject, throwError } from 'rxjs';
import { ZodError } from 'zod';
import {
  localRoute971Fixture,
  operationalJourneyFixture,
} from '../../../../testing/fixtures/journey-pattern.fixture';
import {
  projectedStopProgressFixture,
  stopProgressFixture,
} from '../../../../testing/fixtures/stop-progress.fixture';
import { TEST_LINES } from '../../../../testing/fixtures/transit.fixture';
import { BusLine } from '../../../core/schemas/bus-line.schema';
import {
  JourneyPattern,
  OperationalJourneyPatternsResponseSchema,
} from '../../../core/schemas/journey-pattern.schema';
import { RealTimeBusSchema } from '../../../core/schemas/real-timeBus.schema';
import {
  StopProgressResponseSchema,
  VehicleStopProgress,
} from '../../../core/schemas/stop-progress.schema';
import { BusLinesService } from '../../../core/services/bus-lines.service';
import { FavoritesService } from '../../../core/services/favorites.service';
import {
  JOURNEY_PREVIEW_CONFIG,
  JourneyPatternsService,
} from '../../../core/services/journey-patterns.service';
import {
  InvalidPositionsEnvelopeError,
  RealtimeService,
} from '../../../core/services/real-time.service';
import { StopProgressService } from '../../../core/services/stop-progress.service';
import { MapComponent } from '../../../shared/components/map/map.component';
import { LineDetailsComponent } from '../line-details.component';

@Component({ selector: 'app-map', standalone: true, template: '' })
class StubMap {
  height = input<number | string>(400);
  compact = input(false);
  adaptiveBusMarkers = input(false);
  fitKey = input<string | number | null>(null);
  popupLine = input<BusLine | null>(null);
  busPopupVariant = input<'default' | 'line-details'>('default');
  inlineBusSelection = input(false);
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
  const preferenceKey = 'open-transit-gtfs-diagnostics';
  beforeEach(() => localStorage.removeItem(preferenceKey));
  afterEach(() => localStorage.removeItem(preferenceKey));
  const lines = {
    getById: vi.fn(),
    resolveLineDirection: vi.fn(),
    getStops: vi.fn(),
    getRoutePath: vi.fn(),
  };
  const favorites = { getFavorites: vi.fn(), addFavorite: vi.fn(), removeFavorite: vi.fn() };
  const realtime = { getBuses: vi.fn() };
  const gtfs = { getPreview: vi.fn(), getOperational: vi.fn(), getLinePreview: vi.fn() };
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
  // Synthetic contract fixture with supplied OPE-39 reference IDs, NOT a captured API response.
  function ope39Journey() {
    const raw = operationalJourneyFixture();
    return OperationalJourneyPatternsResponseSchema.parse({
      data: {
        ...raw.data,
        line: { id: 736, code: '373T-10', sptrans_line_id: 33859, sptrans_direction: null },
        patterns: raw.data.patterns.map((pattern) => ({
          ...pattern,
          feed_version_id: 1,
          route_id: 360,
          pattern_id: 618,
          variant_id: 618,
          gtfs_direction_id: 1,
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
    lines.resolveLineDirection.mockReturnValue(of(null));
    favorites.getFavorites.mockReturnValue(of([]));
    favorites.addFavorite.mockReturnValue(of({}));
    favorites.removeFavorite.mockReturnValue(of({}));
    realtime.getBuses.mockReturnValue(of(TEST_LINES[0].buses));
    gtfs.getOperational.mockImplementation((id: number) => of(operational(id)));
  });
  function render(
    gtfsPreviewEnabled = false,
    production = false,
    id = 146,
    optedIn = gtfsPreviewEnabled,
  ) {
    if (optedIn) localStorage.setItem(preferenceKey, 'true');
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

  function progressFor(
    lineId: number,
    prefix: string,
    pattern: JourneyPattern,
    overrides: Partial<VehicleStopProgress> = {},
  ) {
    const { data } = stopProgressFixture(lineId);
    const row = data.vehicles[0];
    return StopProgressResponseSchema.parse({
      data: {
        ...data,
        vehicles: [
          {
            ...row,
            vehicle_prefix: prefix,
            observed_at: new Date().toISOString(),
            feed_version_id: pattern.feed_version_id,
            pattern_id: pattern.pattern_id,
            gtfs_direction_id: pattern.gtfs_direction_id,
            next_stop: { ...row.next_stop, ...pattern.stops[1] },
            ...overrides,
          },
        ],
      },
    });
  }

  function stubOperationalDirections() {
    const outbound = {
      ...TEST_LINES[0],
      id: 17,
      database_id: 17,
      code: '1016-10',
      name: 'Sentido A',
      direction: 1 as const,
      sptrans_id: 831,
      destination: 'Destino de cadastro A',
      expected_destination: 'Destino orientado A',
    };
    const inbound = {
      ...outbound,
      id: 208,
      database_id: 208,
      name: 'Sentido B',
      direction: 2 as const,
      sptrans_id: 33599,
      expected_destination: null,
      destination: 'Destino de cadastro B',
      buses: [],
    };
    lines.getById.mockImplementation((id: number) => of(id === inbound.id ? inbound : outbound));
    realtime.getBuses.mockImplementation((id: number) =>
      of(id === inbound.id ? [] : outbound.buses),
    );
    gtfs.getOperational.mockImplementation((id: number) => {
      const line = id === inbound.id ? inbound : outbound;
      const { data } = operational(id);
      return of(
        OperationalJourneyPatternsResponseSchema.parse({
          data: {
            ...data,
            line: {
              id,
              code: line.code,
              sptrans_line_id: line.sptrans_id,
              sptrans_direction: line.direction,
            },
            ...(line === inbound && {
              status: 'unavailable',
              reason: 'no_active_confirmed_pattern',
              patterns: [],
            }),
          },
        }),
      );
    });
    return { outbound, inbound };
  }

  it('alternates both senses on demand using the resolved IDs, including a sense without vehicles or GTFS', async () => {
    const { outbound, inbound } = stubOperationalDirections();
    lines.resolveLineDirection
      .mockReturnValueOnce(of(inbound.id))
      .mockReturnValueOnce(of(outbound.id));
    const fixture = render(false, false, outbound.id);
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockImplementation(async (commands) => {
        params.next(convertToParamMap({ id: String(commands[1]) }));
        return true;
      });
    const destination = () => host.querySelector<HTMLButtonElement>('.line-destination');
    expect(destination()?.textContent?.trim()).toBe(outbound.expected_destination);
    expect(destination()?.disabled).toBe(false);
    expect(lines.resolveLineDirection).not.toHaveBeenCalled();

    component.selectBus(component.validBuses()[0].prefix);
    fixture.detectChanges();
    expect(stopProgress.getOperational).toHaveBeenCalledExactlyOnceWith(
      outbound.id,
      component.validBuses()[0].prefix,
    );
    expect(component.stopProgress.reason()).toBe('no_eligible_pattern');
    expect(host.querySelector('app-vehicle-telemetry')).not.toBeNull();
    const switching = vi.spyOn(component, 'switchDirection');
    destination()?.click();
    await switching.mock.results[0].value;
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/lines', inbound.id]);
    expect(lines.resolveLineDirection).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: outbound.id, code: outbound.code, sptransId: 831 }),
      2,
    );
    expect(component.line()?.sptrans_id).toBe(inbound.sptrans_id);
    expect(host.querySelector('h1')?.textContent).toBe(inbound.name);
    expect(component.buses()).toEqual([]);
    expect(component.selectedBus()).toBeNull();
    expect(component.selectedProgress()).toBeNull();
    expect(host.querySelector('app-vehicle-telemetry')).toBeNull();
    expect(component.previewPattern()).toBeNull();
    expect(destination()?.textContent?.trim()).toBe(inbound.destination);
    expect(destination()?.disabled).toBe(false);
    expect(stopProgress.getOperational).toHaveBeenCalledTimes(1);

    destination()?.click();
    await switching.mock.results[1].value;
    fixture.detectChanges();
    expect(lines.resolveLineDirection).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: inbound.id, code: inbound.code, sptransId: 33599 }),
      1,
    );
    expect(navigate.mock.calls.map(([commands]) => commands)).toEqual([
      ['/lines', inbound.id],
      ['/lines', outbound.id],
    ]);
    expect(component.line()?.sptrans_id).toBe(outbound.sptrans_id);
    expect(component.selectedBus()).toBeNull();
    expect(gtfs.getOperational.mock.calls).toEqual([[outbound.id], [inbound.id], [outbound.id]]);
    expect(realtime.getBuses.mock.calls).toEqual([[outbound.id], [inbound.id], [outbound.id]]);
  });

  it('blocks duplicate navigation and reuses a valid result after a failed navigation', async () => {
    const { outbound, inbound } = stubOperationalDirections();
    const pending = new Subject<number | null>();
    lines.resolveLineDirection.mockReturnValueOnce(pending);
    const fixture = render(false, false, outbound.id);
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);
    const first = component.switchDirection();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.line-destination')?.disabled).toBe(true);
    await component.switchDirection();
    expect(navigate).not.toHaveBeenCalled();
    expect(lines.resolveLineDirection).toHaveBeenCalledOnce();

    pending.next(inbound.id);
    await first;
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/lines', inbound.id]);
    await component.switchDirection();
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(lines.resolveLineDirection).toHaveBeenCalledOnce();
  });

  it('keeps the registered direction navigable when the journey request fails', async () => {
    const { outbound, inbound } = stubOperationalDirections();
    gtfs.getOperational.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    realtime.getBuses.mockReturnValueOnce(of([]));
    lines.resolveLineDirection.mockReturnValueOnce(of(inbound.id));
    const fixture = render(false, false, outbound.id);
    const host: HTMLElement = fixture.nativeElement;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(host.textContent).toContain('Não foi possível carregar o percurso.');
    expect(host.textContent).toContain('Nenhum veículo localizado no momento.');
    expect(host.querySelector<HTMLButtonElement>('.line-destination')?.disabled).toBe(false);
    await fixture.componentInstance.switchDirection();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/lines', inbound.id]);
  });

  it('drops a late direction resolution after navigating to a different line', async () => {
    const { outbound, inbound } = stubOperationalDirections();
    const previous = new Subject<number | null>();
    lines.resolveLineDirection.mockReturnValueOnce(previous);
    const fixture = render(false, false, outbound.id);
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);
    const switching = component.switchDirection();
    expect(previous.observed).toBe(true);
    params.next(convertToParamMap({ id: String(inbound.id) }));
    fixture.detectChanges();
    expect(previous.observed).toBe(false);

    previous.next(700);
    await switching;
    expect(navigate).not.toHaveBeenCalled();
    expect(lines.resolveLineDirection).toHaveBeenCalledOnce();
    expect(component.line()?.sptrans_id).toBe(inbound.sptrans_id);
  });

  it.each([false, true])(
    'keeps the destination when resolution is unavailable (HTTP error=%s)',
    async (fails) => {
      const { outbound } = stubOperationalDirections();
      lines.resolveLineDirection.mockReturnValueOnce(
        fails ? throwError(() => new HttpErrorResponse({ status: 503 })) : of(null),
      );
      const fixture = render(false, false, outbound.id);
      const component = fixture.componentInstance;
      const host: HTMLElement = fixture.nativeElement;
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);
      await component.switchDirection();
      fixture.detectChanges();
      expect(host.querySelector('.line-destination')?.textContent?.trim()).toBe(
        outbound.expected_destination,
      );
      expect(navigate).not.toHaveBeenCalled();
      expect(component.line()?.sptrans_id).toBe(outbound.sptrans_id);
    },
  );

  it.each([
    { circular: true, sl: 1 },
    { circular: false, sl: null },
    { circular: false, sl: 0 },
  ])('does not infer another sense with circular=$circular and SL=$sl', ({ circular, sl }) => {
    const { outbound } = stubOperationalDirections();
    lines.getById.mockReturnValueOnce(of({ ...outbound, circular }));
    const { data } = operational(outbound.id);
    gtfs.getOperational.mockReturnValueOnce(
      of({
        data: {
          ...data,
          line: {
            ...data.line,
            code: outbound.code,
            sptrans_line_id: outbound.sptrans_id,
            sptrans_direction: sl,
          },
        },
      }),
    );
    const fixture = render(false, false, outbound.id);
    const host: HTMLElement = fixture.nativeElement;
    const destination = host.querySelector<HTMLButtonElement>('.line-destination');
    expect(destination?.textContent?.trim()).toBe(outbound.expected_destination);
    expect(destination?.disabled).toBe(true);
    expect(lines.resolveLineDirection).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'keeps diagnostics out of the passenger page in production=%s',
    (production) => {
      const fixture = render(true, production, 14);
      const component = fixture.componentInstance;
      component.selectBus(component.validBuses()[0].prefix);
      component.mapExpanded.set(true);
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      expect(localStorage.getItem(preferenceKey)).toBe('true');
      expect(
        host.querySelector(
          '.published-preview-toggle, .gtfs-diagnostics, .published-preview-stops',
        ),
      ).toBeNull();
      expect(host.textContent).not.toMatch(
        /Visualizar GTFS|Prévia GTFS|ambiguous_gtfs_preview_candidate|Linha interna/,
      );
      expect(gtfs.getOperational).toHaveBeenCalledExactlyOnceWith(14);
      expect(stopProgress.getOperational).toHaveBeenCalledExactlyOnceWith(
        14,
        component.validBuses()[0].prefix,
      );
      expect(gtfs.getLinePreview).not.toHaveBeenCalled();
      expect(gtfs.getPreview).not.toHaveBeenCalled();
      expect(stopProgress.getPreview).not.toHaveBeenCalled();
    },
  );

  it.each([
    { id: 17, code: '1016-10', cl: 831, sl: 1, count: 3 },
    { id: 18, code: '1016-10', cl: 33599, sl: 2, count: 4 },
    { id: 1750, code: '6L01-10', cl: 33939, sl: 2, count: 53 },
    { id: 14, code: '1014-10', cl: 35377, sl: 2, count: 40, derived: true },
  ])(
    'keeps ordered occurrences for line $id while withholding ambiguous GTFS map layers',
    async (scenario) => {
      const { id, code, cl, sl, count, derived } = scenario;
      const base = operationalJourneyFixture().data.patterns[0];
      const line = { id, code, sptrans_line_id: cl, sptrans_direction: sl };
      // Synthetic coordinates and labels, with 1750 identity and occurrence count from the report.
      const stops = Array.from({ length: count }, (_, index) => ({
        ...base.stops[index % base.stops.length],
        name: `Ponto ${index + 1}`,
        pattern_sequence: index + 1,
      }));
      const response = OperationalJourneyPatternsResponseSchema.parse({
        data: {
          contract_version: 1,
          line,
          status: 'available',
          reason: null,
          patterns: [
            {
              ...base,
              route_id: id === 1750 ? 863 : base.route_id,
              feed_version_id: id === 1750 ? 1 : derived ? 2 : base.feed_version_id,
              pattern_id: id === 1750 ? 1477 : derived ? 4513 : base.pattern_id,
              variant_id: id === 1750 ? 1477 : derived ? 4513 : base.variant_id,
              shape_id: id === 1750 ? 903 : base.shape_id,
              ...(derived && {
                is_derived: true,
                derived_pattern_code: '3.2',
                source_feed_version_id: 1,
                parent_pattern_id: 3,
              }),
              stops,
              origin: stops[0],
              destination: stops[stops.length - 1],
            },
          ],
        },
      });
      const pattern = response.data.patterns[0];
      gtfs.getOperational.mockReturnValueOnce(of(response));
      lines.getById.mockReturnValueOnce(
        of({ ...TEST_LINES[0], id, database_id: id, code, sptrans_id: cl, direction: sl }),
      );
      const fixture = render(false, false, id);
      const component = fixture.componentInstance;
      const host: HTMLElement = fixture.nativeElement;
      const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
      const renderedStops = () =>
        Array.from(host.querySelectorAll('.journey-stop-content h3'), (node) => node.textContent);
      const expectedStops = stops.map((stop) => stop.name);
      expect(component.staticJourneyPattern()).toBe(pattern);
      expect(map.journeyPattern()).toBeNull();
      expect(renderedStops()).toEqual(expectedStops);
      expect(lines.resolveLineDirection).not.toHaveBeenCalled();
      expect(stopProgress.getOperational).not.toHaveBeenCalled();

      const bus = component.validBuses()[0];
      stopProgress.getOperational.mockReturnValueOnce(
        of(
          progressFor(id, bus.prefix, pattern, {
            sptrans_line_id: cl,
            sptrans_direction: sl === 1 ? 1 : 2,
            match_status: 'ambiguous',
          }),
        ),
      );
      map.selectedBusChange.emit(bus.prefix);
      fixture.detectChanges();
      expect(stopProgress.getOperational).toHaveBeenCalledExactlyOnceWith(id, bus.prefix);
      expect(component.staticJourneyPattern()).toBe(pattern);
      expect(map.journeyPattern()).toBeNull();
      expect(renderedStops()).toEqual(expectedStops);
      expect(host.querySelector('.vehicle-projection, .telemetry-distance')).toBeNull();
      expect(host.querySelector('.telemetry-metrics strong')?.textContent?.trim()).toBe('—');

      if (id === 1750) {
        // The service contract tests verify that an empty legacy stops array resolves only an ID.
        lines.resolveLineDirection.mockReturnValueOnce(of(1749));
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(false);
        await component.switchDirection();
        fixture.detectChanges();
        expect(lines.resolveLineDirection).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ id: 1750, sptransId: 33939 }),
          1,
        );
        expect(navigate).toHaveBeenCalledExactlyOnceWith(['/lines', 1749]);
        expect(component.staticJourneyPattern()).toBe(pattern);
        expect(map.journeyPattern()).toBeNull();
        expect(renderedStops()).toEqual(expectedStops);
      }
      expect(lines.getStops).not.toHaveBeenCalled();
      expect(gtfs.getLinePreview).not.toHaveBeenCalled();
    },
  );

  it('loads automatically using the operational request identity without technical forms or OSRM', () => {
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-theme-switcher')).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-label="Voltar para busca"]')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[aria-label="Informações sobre os dados"]'),
    ).not.toBeNull();
    expect(gtfs.getOperational).toHaveBeenCalledWith(146);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(gtfs.getLinePreview).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.published-preview-toggle')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-gtfs-preview-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('#gtfs-feed')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('CALLAO');
    expect(fixture.nativeElement.querySelector('.gtfs-stops-section')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#bus-journey-context')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Selecione um ônibus no mapa');
    expect(fixture.componentInstance.previewPattern()?.stops).toHaveLength(19);
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(map.journeyMode()).toBe(true);
    expect(map.journeyPattern()).toBeNull();
    expect(map.buses()).toBe(fixture.componentInstance.buses());
    expect(fixture.nativeElement.querySelectorAll('.vehicle-card')).toHaveLength(4);
    expect(lines.getStops).not.toHaveBeenCalled();
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });
  it.each([1, 2])(
    'uses confirmed patterns for line %s and switches synchronized patterns',
    (id) => {
      const fixture = render(true, false, id, false);
      const component = fixture.componentInstance;
      component.selectBus(component.validBuses()[0].prefix);
      fixture.detectChanges();
      expect(gtfs.getPreview).not.toHaveBeenCalled();
      expect(gtfs.getOperational).toHaveBeenCalledExactlyOnceWith(id);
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
        const option = Array.from(
          host.querySelectorAll<HTMLButtonElement>('.journey-option[aria-pressed]'),
        ).find((button) => button.value === component.journeys.key(pattern));
        expect(option).toBeDefined();
        option?.click();
        fixture.detectChanges();
        expect(option?.getAttribute('aria-pressed')).toBe('true');
        expect(host.querySelectorAll('.journey-option[aria-pressed="true"]')).toHaveLength(1);
        expect(component.previewPattern()).toBe(pattern);
        expect(pattern.geometry?.coordinates).toHaveLength(points);
        expect(pattern.stops).toHaveLength(stops);
        expect(host.querySelectorAll('.gtfs-pattern-stops li')).toHaveLength(stops);
        expect(host.querySelector('.vehicle-projection')).toBeNull();
        expect(fixture.nativeElement.querySelector('.stops-timeline')).toBeNull();
        const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
        expect(map.journeyPattern()).toBeNull();
        expect(map.routePoints()).toEqual([]);
      }
      expect(lines.getRoutePath).not.toHaveBeenCalled();
    },
  );
  it('prioritizes line 1 operational journeys and progress, preserving ETA, metres and proportional projection', () => {
    const response = operational(1);
    response.data.patterns = [response.data.patterns[0]];
    response.data.line.sptrans_line_id = 2506;
    gtfs.getOperational.mockReturnValue(of(response));
    const fixture = render(true, false, 1);
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const bus = component.validBuses()[0];
    const pattern = component.previewPattern();
    if (!pattern) throw new Error('Missing operational fixture pattern');
    const raw = projectedStopProgressFixture();
    const row = raw.data.vehicles[0];
    stopProgress.getOperational.mockReturnValue(
      of(
        StopProgressResponseSchema.parse({
          data: {
            ...raw.data,
            vehicles: [
              {
                ...row,
                operational_line_id: 1,
                sptrans_line_id: 2506,
                vehicle_prefix: bus.prefix,
                observed_at: new Date().toISOString(),
                feed_version_id: pattern.feed_version_id,
                pattern_id: pattern.pattern_id,
                previous_stop: { ...row.previous_stop, ...pattern.stops[0] },
                next_stop: { ...row.next_stop, ...pattern.stops[1] },
                upcoming_stops: row.upcoming_stops.map((stop, index) => ({
                  ...stop,
                  stop_id: pattern.stops[index + 1].gtfs_stop_id,
                  stop_sequence: pattern.stops[index + 1].pattern_sequence,
                  eta_status: 'available',
                  eta_minutes: 5,
                })),
              },
            ],
          },
        }),
      ),
    );
    expect(gtfs.getOperational).toHaveBeenCalledExactlyOnceWith(1);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(pattern).toMatchObject({
      official: true,
      matching_status: 'confirmed',
      pattern_id: 1655,
    });
    component.selectBus(bus.prefix);
    fixture.detectChanges();
    expect(stopProgress.getOperational).toHaveBeenCalledExactlyOnceWith(1, bus.prefix);
    expect(stopProgress.getPreview).not.toHaveBeenCalled();
    expect(component.selectedProgress()).toMatchObject({
      operational_line_id: 1,
      vehicle_prefix: bus.prefix,
      feed_version_id: pattern.feed_version_id,
      pattern_id: pattern.pattern_id,
    });
    expect(host.querySelector('.telemetry-metrics strong')?.textContent?.trim()).toBe('5 min');
    expect(host.querySelector('.telemetry-distance')?.textContent).toBe('350 m');
    expect(
      parseFloat(host.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(30);
    expect(host.querySelector('.stop-distance')?.textContent).toBe('350 m');

    component.stopProgress.vehicles.update((rows) =>
      rows.map((value) => ({
        ...value,
        upcoming_stops: value.upcoming_stops?.map((stop) => ({ ...stop, eta_minutes: null })),
      })),
    );
    fixture.detectChanges();
    expect(host.querySelector('.telemetry-metrics strong')?.textContent?.trim()).toBe('—');
    expect(host.querySelector('.telemetry-distance')?.textContent).toBe('350 m');

    component.selectBus(null);
    fixture.detectChanges();
    expect(component.mapJourneyPattern()).toBeNull();
    expect(component.staticJourneyPattern()).toBe(pattern);
    expect(host.querySelector('app-vehicle-telemetry')).toBeNull();
    expect(host.querySelector('app-journey-stops')).not.toBeNull();
    expect(stopProgress.getPreview).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('leaves unavailable line 1 operational journeys unavailable without implicit preview', () => {
    const raw = operational(1);
    gtfs.getOperational.mockReturnValue(
      of(
        OperationalJourneyPatternsResponseSchema.parse({
          data: {
            ...raw.data,
            status: 'unavailable',
            reason: 'no_active_confirmed_pattern',
            patterns: [],
          },
        }),
      ),
    );
    const component = render(true, false, 1).componentInstance;
    expect(component.journeys.state()).toBe('unavailable');
    expect(component.previewPattern()).toBeNull();
    expect(gtfs.getOperational).toHaveBeenCalledExactlyOnceWith(1);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(stopProgress.getPreview).not.toHaveBeenCalled();
  });

  it('uses operational line 736 with local preview enabled and waits for a vehicle before requesting progress', () => {
    gtfs.getOperational.mockReturnValue(of(ope39Journey()));
    lines.getById.mockReturnValueOnce(
      of({
        ...TEST_LINES[0],
        id: 736,
        database_id: 736,
        sptrans_id: 33859,
        code: '373T-10',
        direction: null,
      }),
    );
    const fixture = render(true, false, 736);
    const component = fixture.componentInstance;
    expect(gtfs.getOperational).toHaveBeenCalledWith(736);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(component.previewPattern()).toMatchObject({
      feed_version_id: 1,
      route_id: 360,
      pattern_id: 618,
      gtfs_direction_id: 1,
    });
    expect(component.popupLine()?.database_id).toBe(736);
    expect(component.popupLine()?.sptrans_id).toBe(33859);
    expect(stopProgress.getOperational).not.toHaveBeenCalled();
    component.selectBus(component.validBuses()[0].prefix);
    fixture.detectChanges();
    expect(stopProgress.getOperational).toHaveBeenCalledExactlyOnceWith(
      736,
      component.validBuses()[0].prefix,
    );
    expect(stopProgress.getOperational.mock.calls.map(([lineId]) => lineId)).not.toContain(33859);
    expect(stopProgress.getPreview).not.toHaveBeenCalled();
    // A legitimate unavailable progress RESPONSE is distinct from no request.
    expect(component.stopProgress.error()).toBeNull();
    expect(component.progressPresentation().label).toBe('Próxima parada não identificada');
    fixture.destroy();
  });

  it('does not request progress or preview for line 736 when operational journeys are unavailable', () => {
    const raw = ope39Journey();
    gtfs.getOperational.mockReturnValue(
      of(
        OperationalJourneyPatternsResponseSchema.parse({
          data: {
            ...raw.data,
            status: 'unavailable',
            reason: 'no_active_confirmed_pattern',
            patterns: [],
          },
        }),
      ),
    );
    const fixture = render(true, false, 736);
    const component = fixture.componentInstance;
    component.selectBus(component.validBuses()[0].prefix);
    fixture.detectChanges();
    expect(component.selectedBus()).not.toBeNull();
    expect(component.journeys.state()).toBe('unavailable');
    expect(component.previewPattern()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Percurso indisponível no momento.');
    expect(stopProgress.getOperational).not.toHaveBeenCalled();
    expect(gtfs.getPreview).not.toHaveBeenCalled();
    expect(stopProgress.getPreview).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it.each([1, 736])(
    'distinguishes a rejected line %s journey contract from legitimate unavailability without fallback',
    (id) => {
      const raw = ope39Journey();
      gtfs.getOperational.mockReturnValue(
        defer(() =>
          of(
            OperationalJourneyPatternsResponseSchema.parse({
              data: {
                ...raw.data,
                patterns: raw.data.patterns.map((pattern) => ({ ...pattern, official: false })),
              },
            }),
          ),
        ),
      );
      const fixture = render(true, false, id);
      const component = fixture.componentInstance;
      component.selectBus(component.validBuses()[0].prefix);
      fixture.detectChanges();
      expect(component.journeys.state()).toBe('error');
      expect(component.journeys.message()).toBe('Não foi possível validar os dados do percurso.');
      expect(component.previewPattern()).toBeNull();
      expect(stopProgress.getOperational).not.toHaveBeenCalled();
      expect(gtfs.getPreview).not.toHaveBeenCalled();
      fixture.destroy();
    },
  );

  it('cancels the previous vehicle progress search when the line changes', () => {
    const previous = new Subject<ReturnType<typeof StopProgressResponseSchema.parse>>();
    stopProgress.getOperational.mockReturnValueOnce(previous);
    gtfs.getOperational.mockImplementation((id: number) =>
      of(id === 736 ? ope39Journey() : operational(id)),
    );
    const fixture = render(true, false, 1);
    const component = fixture.componentInstance;
    const bus = component.validBuses()[0];
    const pattern = component.previewPattern();
    if (!pattern) throw new Error('Missing operational pattern');
    component.selectBus(bus.prefix);
    fixture.detectChanges();
    expect(previous.observed).toBe(true);

    params.next(convertToParamMap({ id: '736' }));
    fixture.detectChanges();
    expect(previous.observed).toBe(false);
    expect(component.selectedBus()).toBeNull();
    previous.next(progressFor(1, bus.prefix, pattern));
    component.selectBus(component.validBuses()[0].prefix);
    fixture.detectChanges();
    expect(component.previewPattern()?.pattern_id).toBe(618);
    expect(component.mapJourneyPattern()).toBeNull();
    expect(component.staticJourneyPattern()?.pattern_id).toBe(618);
    expect(component.selectedProgress()).toBeNull();
    expect(stopProgress.getOperational.mock.calls).toEqual([
      [1, bus.prefix],
      [736, component.validBuses()[0].prefix],
    ]);
    expect(stopProgress.getPreview).not.toHaveBeenCalled();
  });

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

  it.each([0, 1, 2, 5])(
    'keeps the destination and renders a pattern picker when %s patterns require a choice',
    (count) => {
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
      const options = host.querySelectorAll<HTMLButtonElement>('.journey-option[aria-pressed]');
      expect(host.querySelector('.line-destination')?.textContent?.trim()).toBe(
        TEST_LINES[0].destination,
      );
      expect(options).toHaveLength(count > 1 ? count : 0);
      expect(host.querySelector('.journey-picker select')).toBeNull();
      expect(host.querySelector('.journey-picker')?.getAttribute('role')).toBe('group');
      if (count > 1) {
        expect(options[0].getAttribute('aria-pressed')).toBe('true');
        expect(options[count - 1].textContent?.trim()).toBe(`Test journey ${count}`);
        options[count - 1].click();
        fixture.detectChanges();
        expect(component.previewPattern()?.pattern_id).toBe(patterns[count - 1].pattern_id);
        expect(options[count - 1].value).toBe(component.journeys.key(patterns[count - 1]));
        const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
        expect(map.journeyPattern()).toBeNull();
        expect(map.routePoints()).toEqual([]);
        expect(host.querySelector('.journey-picker')?.textContent).not.toMatch(
          /Ida|Volta|direção 0|direção 1/i,
        );
      }
      expect(lines.getRoutePath).not.toHaveBeenCalled();
    },
  );

  it('never activates local preview in production or for another line', () => {
    render(true, true, 1);
    expect(gtfs.getOperational).toHaveBeenCalledWith(1);
    expect(gtfs.getPreview).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 500])('preserves HTTP %s without preview or OSRM fallback', (status) => {
    gtfs.getOperational.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    const component = render(true, false, 1).componentInstance;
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
  it('keeps the selected bus visible when the operational pattern is unavailable', () => {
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
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    host.querySelector<HTMLButtonElement>('.vehicle-card')?.click();
    fixture.detectChanges();
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(map.buses()).toBe(component.buses());
    expect(map.journeyPattern()).toBeNull();
    expect(host.querySelector('app-journey-stops')).toBeNull();
    expect(host.textContent).toContain('Percurso indisponível no momento.');
    expect(stopProgress.getOperational).not.toHaveBeenCalled();
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });
  it('keeps GPS and telemetry when an associated pattern has no geometry', () => {
    const response = operational(146);
    const pattern = response.data.patterns[0];
    response.data.patterns = [
      { ...pattern, geometry_status: 'unavailable', geometry: null, bbox: null },
    ];
    gtfs.getOperational.mockReturnValueOnce(of(response));
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const bus = component.validBuses()[0];
    stopProgress.getOperational.mockReturnValueOnce(of(progressFor(146, bus.prefix, pattern)));

    component.selectBus(bus.prefix);
    fixture.detectChanges();
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(map.buses()).toBe(component.buses());
    expect(map.journeyPattern()).toBeNull();
    expect(host.querySelector('app-vehicle-telemetry')).not.toBeNull();
    expect(host.querySelector('app-journey-stops')).toBeNull();
    expect(host.textContent).toContain('Percurso indisponível no momento.');
    expect(lines.getRoutePath).not.toHaveBeenCalled();
  });

  it('uses compact markers in the card and general markers in the expanded map', () => {
    const fixture = render();
    const compactMap = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(compactMap.compact()).toBe(true);
    expect(compactMap.inlineBusSelection()).toBe(true);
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
    expect(expandedMap.inlineBusSelection()).toBe(true);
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
    expect(host.querySelector('.journey-dropdown')).not.toBeNull();
    expect(host.querySelector('.vehicle-projection')).toBeNull();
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
    expect(host.querySelector('.gtfs-stops-section')).not.toBeNull();
  });

  it('preserves static stops while adding and clearing telemetry from a marker', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(host.querySelector('.gtfs-stops-section')).not.toBeNull();
    expect(map.journeyPattern()).toBeNull();
    expect(map.buses()).toBe(component.buses());
    expect(map.inlineBusSelection()).toBe(true);
    const pattern = component.previewPattern();
    const bus = component.validBuses()[0];
    if (!pattern) throw new Error('Missing operational pattern');
    stopProgress.getOperational.mockReturnValue(of(progressFor(146, bus.prefix, pattern)));
    map.selectedBusChange.emit(bus.prefix);
    fixture.detectChanges();
    expect(host.querySelector('.gtfs-stops-section')).not.toBeNull();
    expect(host.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(true);
    expect(map.journeyPattern()).toBe(pattern);
    expect(
      Array.from(host.querySelectorAll('.journey-stop-content h3'), (node) => node.textContent),
    ).toEqual(pattern.stops.slice(1).map((stop) => stop.name));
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
    expect(host.querySelector('.gtfs-stops-section')).not.toBeNull();
    expect(host.querySelector('#bus-journey-context')).toBeNull();
    expect(map.journeyPattern()).toBeNull();
    expect(map.buses()).toBe(component.buses());
  });

  const incompatibleProgress: { scenario: string; overrides: Partial<VehicleStopProgress> }[] = [
    { scenario: 'indisponível', overrides: { match_status: 'unavailable' } },
    { scenario: 'ambíguo', overrides: { match_status: 'ambiguous' } },
    { scenario: 'provisório', overrides: { match_status: 'provisional' } },
    { scenario: 'desatualizado', overrides: { observed_at: '2020-01-01T00:00:00Z' } },
    { scenario: 'com pattern divergente', overrides: { pattern_id: 9876 } },
    { scenario: 'com feed divergente', overrides: { feed_version_id: 9876 } },
    { scenario: 'com CL divergente', overrides: { sptrans_line_id: 9876 } },
    { scenario: 'com sentido operacional divergente', overrides: { sptrans_direction: 2 } },
    { scenario: 'com sentido GTFS divergente', overrides: { gtfs_direction_id: 1 } },
    { scenario: 'sem sentido GTFS no progresso', overrides: { gtfs_direction_id: null } },
    { scenario: 'sem feed no progresso', overrides: { feed_version_id: null } },
    { scenario: 'sem pattern no progresso', overrides: { pattern_id: null } },
    { scenario: 'sem horário no progresso', overrides: { observed_at: null } },
  ];
  it.each(incompatibleProgress)(
    'withholds map layers and keeps static stops for progress $scenario',
    ({ overrides }) => {
      lines.getById.mockReturnValueOnce(of({ ...TEST_LINES[0], sptrans_id: 999 }));
      const fixture = render();
      const component = fixture.componentInstance;
      const host: HTMLElement = fixture.nativeElement;
      const bus = component.validBuses()[0];
      const pattern = component.previewPattern();
      if (!pattern) throw new Error('Missing operational pattern');
      stopProgress.getOperational.mockReturnValueOnce(
        of(
          progressFor(146, bus.prefix, pattern, {
            ...overrides,
            confidence_reason: 'diagnostic_reason_must_stay_private',
          }),
        ),
      );

      host.querySelector<HTMLButtonElement>('.vehicle-card')?.click();
      fixture.detectChanges();
      const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
      expect(map.selectedBusPrefix()).toBe(bus.prefix);
      expect(map.buses()).toBe(component.buses());
      expect(map.journeyPattern()).toBeNull();
      expect(host.querySelectorAll('.gtfs-pattern-stops li')).toHaveLength(pattern.stops.length);
      expect(host.querySelector('.vehicle-projection')).toBeNull();
      expect(host.textContent).not.toContain('diagnostic_reason_must_stay_private');
    },
  );

  it('cancels in-flight progress on a direction change and ignores its late response', () => {
    const pending = new Subject<ReturnType<typeof StopProgressResponseSchema.parse>>();
    stopProgress.getOperational.mockReturnValueOnce(pending);
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const bus = component.validBuses()[0];
    const [first, second] = component.journeys.patterns();
    component.selectBus(bus.prefix);
    fixture.detectChanges();
    expect(pending.observed).toBe(true);
    expect(host.textContent).toContain('Atualizando percurso…');

    stopProgress.getOperational.mockReturnValueOnce(of(progressFor(146, bus.prefix, second)));
    host.querySelectorAll<HTMLButtonElement>('.journey-option[aria-pressed]')[1].click();
    fixture.detectChanges();
    expect(pending.observed).toBe(false);
    pending.next(progressFor(146, bus.prefix, first));
    fixture.detectChanges();

    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(map.journeyPattern()).toBe(second);
    expect(component.selectedProgress()?.pattern_id).toBe(second.pattern_id);
    expect(host.querySelector('app-journey-stops')).not.toBeNull();
  });

  it('keeps a horizontal row of real prefixes and stable buttons across GPS updates', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const list = host.querySelector<HTMLElement>('.vehicle-list');
    const card = host.querySelector<HTMLButtonElement>('.vehicle-card');
    expect(list?.getAttribute('tabindex')).toBe('0');
    expect(host.querySelector('#vehicles-title')?.textContent).toContain(
      `(${component.validBuses().length})`,
    );
    expect(host.querySelectorAll('.vehicle-card')).toHaveLength(4);
    expect(host.querySelector('app-vehicle-telemetry')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('.vehicle-card'), (button) => button.textContent?.trim()),
    ).toEqual(component.validBuses().map((bus) => bus.prefix));
    expect(card?.getAttribute('aria-label')).toBe('Ônibus ' + component.validBuses()[0].prefix);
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
      '—',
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
    expect(host.querySelector('.vehicle-projection')).toBeNull();
  });

  it('shows each bus ETA only in its selected telemetry and keeps the prefix buttons compact', () => {
    const journeys = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture());
    gtfs.getOperational.mockReturnValue(
      of({ data: { ...journeys.data, line: { ...journeys.data.line, id: 146 } } }),
    );
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const [first, second] = component.validBuses();
    const raw = projectedStopProgressFixture();
    const progress = StopProgressResponseSchema.parse({
      data: {
        ...raw.data,
        vehicles: [first, second].map((bus, index) => ({
          ...raw.data.vehicles[0],
          operational_line_id: 146,
          vehicle_prefix: bus.prefix,
          observed_at: new Date().toISOString(),
          upcoming_stops: raw.data.vehicles[0].upcoming_stops.map((stop) => ({
            ...stop,
            eta_status: 'available',
            eta_minutes: index ? 0 : 5,
          })),
        })),
      },
    });
    stopProgress.getOperational.mockImplementation((_lineId: number, prefix: string) =>
      of({
        data: {
          ...progress.data,
          vehicles: progress.data.vehicles.filter((row) => row.vehicle_prefix === prefix),
        },
      }),
    );
    component.selectBus(first.prefix);
    fixture.detectChanges();
    expect(
      Array.from(host.querySelectorAll('.vehicle-card'), (button) => button.textContent?.trim()),
    ).toEqual(component.validBuses().map((bus) => bus.prefix));
    expect(host.querySelector('.telemetry-metrics strong')?.textContent?.trim()).toBe('5 min');
    expect(host.querySelector('.telemetry-next')?.textContent).toBe('Próxima parada: Middle');
    expect(host.querySelector('.telemetry-distance')?.textContent).toBe('350 m');
    expect(Array.from(host.querySelectorAll('.stop-distance'), (node) => node.textContent)).toEqual(
      ['350 m', '650 m'],
    );
    const timeline = host.querySelector('.journey-dropdown');
    expect(
      parseFloat(host.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(30);
    const cards = host.querySelectorAll<HTMLButtonElement>('.vehicle-card');
    cards[1].click();
    fixture.detectChanges();
    expect(host.querySelector('.telemetry-metrics strong')?.textContent?.trim()).toBe('0 min');
    expect(host.querySelector('.journey-dropdown')).toBe(timeline);
    cards[2].click();
    fixture.detectChanges();
    expect(host.querySelector('.telemetry-metrics strong')?.textContent?.trim()).toBe('—');
    expect(stopProgress.getOperational.mock.calls).toEqual(
      component
        .validBuses()
        .slice(0, 3)
        .map((bus) => [146, bus.prefix]),
    );
    fixture.destroy();
  });

  it('shows candidate progress for the same selected bus from the list or map using one request per selected prefix', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const bus = component.validBuses()[0];
    const pattern = component.previewPattern();
    if (!pattern) throw new Error('Missing pattern');
    const loadedPatterns = component.journeys.patterns();
    component.mapExpanded.set(true);
    fixture.detectChanges();
    const maps = fixture.debugElement
      .queryAll(By.directive(StubMap))
      .map((map) => map.injector.get(StubMap));
    const [map, expandedMap] = maps;
    expect(maps.map((item) => item.journeyPattern())).toEqual([null, null]);
    const staticList = host.querySelector('.journey-dropdown');
    expect(staticList).not.toBeNull();
    for (const item of maps) expect(item.buses()).toBe(component.buses());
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
                gtfs_direction_id: pattern.gtfs_direction_id,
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
    expect(maps.map((item) => item.journeyPattern())).toEqual([pattern, pattern]);
    expect(host.querySelector('.journey-dropdown')).toBe(staticList);
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada: ' + stop.name,
    );
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain('350 m');
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(pattern.stops.length - 1);
    expect(stopProgress.getOperational).toHaveBeenCalledTimes(1);
    expandedMap.selectedBusChange.emit(component.validBuses()[1].prefix);
    fixture.detectChanges();
    expect(maps.map((item) => item.journeyPattern())).toEqual([null, null]);
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada não identificada',
    );
    expect(stopProgress.getOperational).toHaveBeenLastCalledWith(
      146,
      component.validBuses()[1].prefix,
    );
    map.selectedBusChange.emit(bus.prefix);
    fixture.detectChanges();
    expect(maps.map((item) => item.journeyPattern())).toEqual([pattern, pattern]);
    expect(host.querySelector('#bus-journey-context')?.textContent).toContain(
      'Próxima parada: ' + stop.name,
    );
    expect(stopProgress.getOperational.mock.calls).toEqual([
      [146, bus.prefix],
      [146, component.validBuses()[1].prefix],
      [146, bus.prefix],
    ]);
    realtime.getBuses.mockReturnValueOnce(of([{ ...bus, lat: bus.lat + 0.0001 }]));
    component.loadBuses(146);
    fixture.detectChanges();
    expect(component.selectedBus()?.lat).toBe(bus.lat + 0.0001);
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(pattern.stops.length - 1);
    component.journeys.select(component.journeys.key(loadedPatterns[1]));
    fixture.detectChanges();
    expect(component.selectedBusPrefix()).toBe(bus.prefix);
    expect(maps.map((item) => item.journeyPattern())).toEqual([null, null]);
    expect(component.selectedProgress()).toBeNull();
    component.journeys.select(component.journeys.key(pattern));
    fixture.detectChanges();
    expect(maps.map((item) => item.journeyPattern())).toEqual([pattern, pattern]);
    expandedMap.selectedBusChange.emit(null);
    fixture.detectChanges();
    expect(maps.map((item) => item.journeyPattern())).toEqual([null, null]);
    expect(host.querySelector('.journey-dropdown')).not.toBeNull();
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(pattern.stops.length);
    expect(host.querySelector('#bus-journey-context')).toBeNull();
    for (const item of maps) expect(item.buses()).toBe(component.buses());
    expect(component.journeys.patterns()).toBe(loadedPatterns);
    expect(component.previewPattern()).toBe(pattern);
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
            match_status: 'matched',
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
    expect(map.journeyPattern()).toBe(pattern);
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
    expect(component.progressPresentation().confirmed).toBe(true);
    expect(pattern.stops).toHaveLength(3);

    const main = host.querySelector<HTMLDetailsElement>('.journey-dropdown');
    const stop = host.querySelector<HTMLDetailsElement>('.stop-dropdown');
    stop?.querySelector('summary')?.click();
    const refreshedAt = Date.parse(observation) + 10000;
    const refreshedProgress = {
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
    };
    stopProgress.getOperational.mockImplementation((_lineId: number, prefix: string) =>
      of(
        prefix === first.prefix ? refreshedProgress : { data: { ...progress.data, vehicles: [] } },
      ),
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
    expect(host.querySelector('.journey-dropdown')).toBe(main);
    expect(map.journeyPattern()).toBeNull();

    cards[0].click();
    fixture.detectChanges();
    expect(host.querySelector('.journey-dropdown')).not.toBeNull();
    expect(map.journeyPattern()).toBe(pattern);
    expect(host.querySelector('.telemetry-distance')?.textContent).toBe('420 m');
    expect(host.querySelectorAll('.stop-distance')).toHaveLength(2);
    expect(stopProgress.getOperational.mock.calls).toEqual([
      [146, first.prefix],
      [146, first.prefix],
      [146, second.prefix],
      [146, first.prefix],
    ]);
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
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.journey-timeline li')).toHaveLength(17);
    expect(host.querySelector('.vehicle-projection')).toBeNull();

    realtime.getBuses.mockReturnValueOnce(of([]));
    component.loadBuses(146);
    fixture.detectChanges();
    expect(component.selectedBusPrefix()).toBeNull();
    expect(host.querySelector('.clear-bus-selection')).toBeNull();
    expect(host.querySelector('.gtfs-stops-section')).not.toBeNull();
  });

  it('clears selection on line changes and ignores prefixes outside the visible vehicles', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    component.selectBus(component.validBuses()[0].prefix);
    params.next(convertToParamMap({ id: '15' }));
    fixture.detectChanges();
    expect(component.selectedBus()).toBeNull();
    expect(fixture.nativeElement.querySelector('.gtfs-stops-section')).not.toBeNull();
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

  it('keeps the selected vehicle and its last valid position after an invalid envelope', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const bus = component.validBuses()[0];
    component.selectBus(bus.prefix);
    realtime.getBuses.mockReturnValueOnce(
      throwError(() => new InvalidPositionsEnvelopeError(new ZodError([]))),
    );
    component.loadBuses(146);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(component.selectedBus()).toBe(bus);
    expect(host.textContent).toContain('Não foi possível atualizar as posições.');
    expect(host.textContent).not.toContain('Nenhum veículo localizado no momento.');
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
