import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { RealtimeService } from '../../core/services/real-time.service';
import { MapComponent } from '../../shared/components/map/map.component';
import { TEST_LINES, TEST_STOPS } from '../../../testing/fixtures/transit.fixture';
import { RealTimeBusSchema } from '../../core/schemas/real-timeBus.schema';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { LineDetailsComponent } from './line-details.component';

@Component({ selector: 'app-map', standalone: true, template: '' })
class StubMap {
  height = input<number | string>(400);
  compact = input(false);
  adaptiveBusMarkers = input(false);
  fitKey = input<string | number | null>(null);
  popupLine = input<BusLine | null>(null);
  buses = input<unknown[]>([]);
  routePoints = input<unknown[]>([]);
  userPoint = input<unknown>(null);
  focusedPoint = input<unknown>(null);
  centerLat = input(0);
  centerLng = input(0);
}

describe('Line details', () => {
  const lines = { getById: vi.fn(), getStops: vi.fn(), getRoutePath: vi.fn() };
  const favorites = { getFavorites: vi.fn(), addFavorite: vi.fn(), removeFavorite: vi.fn() };
  const realtime = { getBuses: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    lines.getById.mockReturnValue(of(structuredClone(TEST_LINES[0])));
    lines.getStops.mockImplementation((_id: number, direction: number) =>
      of(direction === 2 ? [...TEST_STOPS].reverse() : TEST_STOPS),
    );
    lines.getRoutePath.mockImplementation((points) => of(points));
    favorites.getFavorites.mockReturnValue(of([]));
    favorites.addFavorite.mockReturnValue(of({}));
    favorites.removeFavorite.mockReturnValue(of({}));
    realtime.getBuses.mockReturnValue(of(TEST_LINES[0].buses));
  });
  function render() {
    TestBed.configureTestingModule({
      imports: [LineDetailsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '146' }) } },
        },
        { provide: BusLinesService, useValue: lines },
        { provide: FavoritesService, useValue: favorites },
        { provide: RealtimeService, useValue: realtime },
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
  it('renders summary, compact map, vehicles and stops, and changes the route direction', () => {
    const fixture = render();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('CALLAO');
    expect(fixture.nativeElement.querySelectorAll('.vehicle-card')).toHaveLength(4);
    expect(fixture.nativeElement.querySelectorAll('.stops-timeline li')).toHaveLength(6);
    fixture.nativeElement.querySelectorAll('.direction-selector button')[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.currentDirection()).toBe(2);
    expect(fixture.componentInstance.routePoints()[0]).toEqual({
      lat: TEST_STOPS.at(-1)!.lat,
      lng: TEST_STOPS.at(-1)!.lng,
    });
    expect(fixture.nativeElement.querySelector('.stops-timeline h3').textContent).toContain(
      'Terminal Callao',
    );
  });
  it('selects a stop and exposes it to the map without using the user location', () => {
    const fixture = render();
    const scroll = vi.fn();
    fixture.nativeElement.querySelector('.line-map-card').scrollIntoView = scroll;
    fixture.nativeElement.querySelector('.stop-action').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedStop()).toEqual(TEST_STOPS[0]);
    expect(fixture.componentInstance.userLocation()).toBeNull();
    expect(scroll).toHaveBeenCalled();
    fixture.componentInstance.switchDirection(2);
    expect(fixture.componentInstance.selectedStop()).toBeNull();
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
  it('uses the successful details request identity when the DTO omits its internal ID', () => {
    lines.getById.mockReturnValue(of({
      ...TEST_LINES[0], id: 9999, sptrans_id: 9999, database_id: null,
    }));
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
  it('cancels an outdated route geometry request when switching direction', () => {
    const previous = new Subject<{ lat: number; lng: number }[]>();
    lines.getRoutePath.mockReturnValueOnce(previous);
    const fixture = render();
    expect(previous.observed).toBe(true);
    fixture.componentInstance.switchDirection(2);
    expect(previous.observed).toBe(false);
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
