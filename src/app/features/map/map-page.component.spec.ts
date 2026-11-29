import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { BusLinesService } from '../../core/services/bus-lines.service';
import { RealtimeService } from '../../core/services/real-time.service';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { MapComponent } from '../../shared/components/map/map.component';
import { TEST_LINES, TEST_STOPS } from '../../../testing/fixtures/transit.fixture';
import { MapPageComponent } from './map-page.component';
import { ThemeService } from '../../core/services/theme.service';

@Component({ selector: 'app-map', standalone: true, template: '' })
class StubMap {
  height = input<number | string>(400);
  showZoomControls = input(true);
  adaptiveBusMarkers = input(false);
  compact = input(false);
  selectedBusPrefix = input<string | null | undefined>(undefined);
  selectedBusChange = output<string | null>();
  popupLine = input<BusLine | null>(null);
  fitKey = input<unknown>(null);
  buses = input<unknown[]>([]);
  routePoints = input<unknown[]>([]);
  userPoint = input<unknown>(null);
  zoomIn = vi.fn();
  zoomOut = vi.fn();
}

describe('Live map page', () => {
  const lines = { getAll: vi.fn(), getStops: vi.fn(), getRoutePath: vi.fn() };
  const realtime = { getBuses: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    lines.getAll.mockReturnValue(of(structuredClone(TEST_LINES)));
    lines.getStops.mockReturnValue(of(TEST_STOPS));
    lines.getRoutePath.mockImplementation((points) => of(points));
    realtime.getBuses.mockImplementation((id: number) =>
      of(structuredClone(TEST_LINES.find((line) => line.id === id)?.buses ?? [])),
    );
  });
  function render(params: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [MapPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
        },
        { provide: BusLinesService, useValue: lines },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    TestBed.overrideComponent(MapPageComponent, {
      remove: { imports: [MapComponent] },
      add: { imports: [StubMap] },
    });
    const fixture = TestBed.createComponent(MapPageComponent);
    fixture.detectChanges();
    return fixture;
  }
  it('keeps the approved map layout without sheet panels and preserves selection', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const component = fixture.componentInstance;
    const element = fixture.debugElement.query(By.directive(StubMap));
    const map = element.injector.get(StubMap);
    const buses = map.buses();
    const requests = realtime.getBuses.mock.calls.length;
    expect(host.querySelector('app-map-bottom-sheet')).toBeNull();
    expect(host.querySelector('app-theme-switcher')).toBeNull();
    expect(host.querySelector('.theme-action')).toBeNull();
    expect(host.querySelector('[aria-label="Usar localização atual"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Filtros do mapa"]')).not.toBeNull();
    expect(host.querySelector('.map-vehicle-strip')).toBeNull();
    expect(host.querySelectorAll('app-map')).toHaveLength(1);
    expect(host.querySelector('.map-view > app-map')).not.toBeNull();
    const overlays = host.querySelector('.map-view > .map-overlays');
    expect(overlays).not.toBeNull();
    expect(overlays?.querySelector('.map-live-label')).not.toBeNull();
    expect(overlays?.querySelectorAll('.map-zoom button')).toHaveLength(2);
    expect(overlays?.querySelector('app-map')).toBeNull();
    expect(host.querySelector('.map-page > .map-line-strip')).not.toBeNull();
    map.selectedBusChange.emit(component.visibleBuses()[0].prefix);
    fixture.detectChanges();
    expect(map.selectedBusPrefix()).toBe(component.visibleBuses()[0].prefix);
    map.selectedBusChange.emit(null);
    fixture.detectChanges();
    expect(map.selectedBusPrefix()).toBeNull();
    expect(map.buses()).toBe(buses);
    expect(fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap)).toBe(map);
    expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    host.querySelector<HTMLButtonElement>('[aria-label="Aproximar mapa"]')?.click();
    host.querySelector<HTMLButtonElement>('[aria-label="Afastar mapa"]')?.click();
    expect(map.zoomIn).toHaveBeenCalledOnce();
    expect(map.zoomOut).toHaveBeenCalledOnce();
    component.selectBus(component.visibleBuses()[0].prefix);
    component.selectLine(component.visibleLines()[1]);
    fixture.detectChanges();
    expect(component.selectedBusPrefix()).toBeNull();
  });

  it('uses the compact shared header and functional controls without remounting the map', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const component = fixture.componentInstance;
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    const requests = realtime.getBuses.mock.calls.length;
    expect(host.querySelector('app-page-header #map-title')?.textContent).toBe('Mapa ao vivo');
    expect(host.querySelector('app-page-header .page-heading p')?.textContent).toContain(
      'São Paulo • 3 linhas',
    );
    expect(host.querySelectorAll('.map-page-header .map-page-tools .map-control')).toHaveLength(2);
    expect(host.querySelector('.map-page-header app-page-header [page-actions]')).toBeNull();
    expect(host.querySelector('app-theme-switcher')).toBeNull();
    expect(host.textContent).not.toMatch(/GTFS|matching|publicação ativa/i);
    const gps = vi.spyOn(component, 'useCurrentLocation').mockImplementation(() => undefined);
    host.querySelector<HTMLButtonElement>('[aria-label="Usar localização atual"]')?.click();
    expect(gps).toHaveBeenCalledOnce();
    const toggle = host.querySelector<HTMLButtonElement>('[aria-label="Filtros do mapa"]');
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('#map-filters #map-line-filter')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('.map-close-filters')?.click();
    fixture.detectChanges();
    expect(host.querySelector('#map-filters')).toBeNull();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap)).toBe(map);
    expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
  });

  it('reports observation availability without claiming a live connection or replacing the map', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    const host: HTMLElement = fixture.nativeElement;
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    const bus = component.visibleBuses()[0];
    const requests = realtime.getBuses.mock.calls.length;
    const label = () => host.querySelector('.map-live-label')?.textContent ?? '';

    component.buses.set([{ ...bus, observed_at: new Date().toISOString() }]);
    fixture.detectChanges();
    expect(label()).toContain('1 veículo localizado');
    expect(label()).not.toContain('Ao vivo');
    expect(map.buses()).toEqual(component.visibleBuses());
    expect(map.popupLine()).toEqual(component.selectedLine());
    expect(map.fitKey()).toBe(component.selectedLine()?.id);

    component.buses.set([{ ...bus, observed_at: new Date(Date.now() - 180000).toISOString() }]);
    fixture.detectChanges();
    expect(label()).toContain('Observações desatualizadas');
    expect(map.buses()).toHaveLength(1);

    component.buses.set([{ ...bus, observed_at: undefined }]);
    fixture.detectChanges();
    expect(label()).toContain('Horário não informado');
    component.loadingBuses.set(true);
    fixture.detectChanges();
    expect(label()).toContain('Atualizando');
    component.loadingBuses.set(false);
    component.busesError.set(true);
    fixture.detectChanges();
    expect(label()).toContain('Sem atualização');
    expect(map.buses()).toHaveLength(1);
    expect(fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap)).toBe(map);
    expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    expect(host.querySelector('app-map-bottom-sheet')).toBeNull();
  });

  it('keeps line chips selectable, named and keyboard reachable without inventing operational data', () => {
    const fixture = render();
    const host: HTMLElement = fixture.nativeElement;
    const chips = host.querySelectorAll<HTMLButtonElement>('.map-line-chip');
    expect(host.querySelector('.map-line-strip')?.getAttribute('tabindex')).toBe('0');
    expect(chips).toHaveLength(3);
    expect(chips[1].getAttribute('type')).toBe('button');
    expect(chips[1].querySelector('strong')?.textContent).toBe(TEST_LINES[1].code);
    expect(chips[1].getAttribute('title')).toBe(
      `${TEST_LINES[1].origin} → ${TEST_LINES[1].destination}`,
    );
    chips[1].click();
    fixture.detectChanges();
    expect(chips[1].getAttribute('aria-pressed')).toBe('true');
    expect(chips[0].getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('.map-line-strip')?.textContent).not.toMatch(
      /\d+\s*min\b|km\/h|Sem previsão/,
    );
  });

  it('applies global theme preferences without adding controls or fetching positions again', () => {
    const fixture = render();
    const theme = TestBed.inject(ThemeService);
    const previous = theme.theme();
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    const requests = realtime.getBuses.mock.calls.length;
    for (const preference of ['light', 'dark', 'system'] as const) {
      theme.set(preference);
      fixture.detectChanges();
      TestBed.tick();
      expect(document.documentElement.classList.contains('dark')).toBe(theme.isDark());
      expect(localStorage.getItem('mobility-theme')).toBe(preference);
      expect(fixture.nativeElement.querySelector('app-theme-switcher')).toBeNull();
      expect(fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap)).toBe(map);
    }
    expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    theme.set(previous);
  });
  it('preserves the same selected vehicle through polling and clears it when removed', () => {
    vi.useFakeTimers();
    try {
      const fixture = render();
      const component = fixture.componentInstance;
      const first = component.visibleBuses()[0];
      component.selectBus(first.prefix);
      fixture.detectChanges();
      const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
      const updated = { ...first, lat: first.lat + 0.001 };
      realtime.getBuses.mockReturnValueOnce(of([updated]));
      vi.advanceTimersByTime(10000);
      fixture.detectChanges();
      expect(component.selectedBusPrefix()).toBe(first.prefix);
      expect(map.selectedBusPrefix()).toBe(first.prefix);
      expect(map.buses()).toEqual([updated]);
      expect(fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap)).toBe(map);
      realtime.getBuses.mockReturnValueOnce(of([]));
      vi.advanceTimersByTime(10000);
      fixture.detectChanges();
      expect(component.selectedBusPrefix()).toBeNull();
      expect(map.selectedBusPrefix()).toBeNull();
      expect(fixture.nativeElement.querySelector('.map-message').textContent).toContain(
        'Nenhum veículo',
      );
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
  it('loads available lines and honors a selected line in the URL', () => {
    const fixture = render({ line: '15' });
    expect(lines.getAll).toHaveBeenCalledWith({ per_page: 6 });
    expect(fixture.componentInstance.selectedLine()?.code).toBe('15');
    expect(fixture.componentInstance.visibleBuses()).toHaveLength(7);
    expect(fixture.nativeElement.querySelectorAll('.map-line-chip')).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('.map-live-label').textContent).toContain(
      'Linha 15',
    );
    expect(lines.getStops).not.toHaveBeenCalled();
  });
  it('uses general bus icons that scale with zoom for the live map', () => {
    const fixture = render();
    const map = fixture.debugElement.query(By.directive(StubMap)).injector.get(StubMap);
    expect(map.adaptiveBusMarkers()).toBe(true);
    expect(map.compact()).toBe(false);
    expect(map.popupLine()).toBe(fixture.componentInstance.selectedLine());
  });
  it('cancels a previous positions request when selecting a different line', () => {
    const previous = new Subject<RealTimeBus[]>();
    realtime.getBuses.mockReturnValueOnce(previous);
    const fixture = render();
    expect(previous.observed).toBe(true);
    fixture.nativeElement.querySelectorAll('.map-line-chip')[1].click();
    fixture.detectChanges();
    expect(previous.observed).toBe(false);
    expect(fixture.componentInstance.selectedLine()?.code).toBe('15');
    expect(fixture.componentInstance.visibleBuses()).toHaveLength(7);
  });
  it('filters directions, line text and moving vehicles without stale selections', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    component.onlyMoving.set(true);
    expect(component.visibleBuses()).toHaveLength(2);
    component.setDirection(2);
    expect(component.visibleLines().map((line) => line.code)).toEqual(['152']);
    expect(component.selectedLine()?.code).toBe('152');
    component.setDirection(0);
    component.setLineFilter('CANT');
    expect(component.visibleLines()).toHaveLength(1);
    expect(component.selectedLine()?.code).toBe('15');
    component.setLineFilter('inexistente');
    expect(component.selectedLine()).toBeNull();
    expect(component.visibleBuses()).toHaveLength(0);
    component.setLineFilter('');
    expect(component.selectedLine()?.code).toBe('146');
  });
  it('requests the selected route only when its filter is enabled and clears it on disable', () => {
    const fixture = render({ line: '15' });
    fixture.componentInstance.setShowRoute(true);
    expect(lines.getStops).toHaveBeenCalledWith(15, 1);
    expect(fixture.componentInstance.routePoints()).toHaveLength(6);
    fixture.componentInstance.setShowRoute(false);
    expect(fixture.componentInstance.routePoints()).toHaveLength(0);
  });
  it('permite tentar novamente sem oferecer entrada demonstrativa quando a API falha', () => {
    lines.getAll.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = render();
    expect(fixture.nativeElement.querySelector('.map-empty').textContent).toContain(
      'Não foi possível carregar',
    );
    expect(fixture.nativeElement.querySelector('a[href="/preview/map"]')).toBeNull();
    lines.getAll.mockReturnValue(of(TEST_LINES));
    fixture.nativeElement.querySelector('.map-empty button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.map-line-chip')).toHaveLength(3);
  });
  it('continues polling after an error and cancels polling when destroyed', () => {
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
      expect(fixture.componentInstance.visibleBuses()).toHaveLength(4);
      fixture.destroy();
      const requests = realtime.getBuses.mock.calls.length;
      vi.advanceTimersByTime(20000);
      expect(realtime.getBuses).toHaveBeenCalledTimes(requests);
    } finally {
      vi.useRealTimers();
    }
  });
  it('solicita GPS sem inventar posição enquanto aguarda o navegador', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    try {
      const fixture = render();
      fixture.componentInstance.useCurrentLocation();
      expect(getCurrentPosition).toHaveBeenCalledOnce();
      expect(fixture.componentInstance.userPoint()).toBeNull();
      expect(fixture.componentInstance.locating()).toBe(true);
      expect(fixture.componentInstance.liveLabel()).not.toContain('DEMO');
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else Reflect.deleteProperty(navigator, 'geolocation');
    }
  });
  it('does not use a SPTrans-only identifier for the internal positions endpoint', () => {
    lines.getAll.mockReturnValue(of([{ ...TEST_LINES[0], database_id: null }]));
    const fixture = render();
    expect(realtime.getBuses).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedLine()).toBeNull();
    expect(fixture.nativeElement.querySelector('.map-line-chip').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.map-message').textContent).toContain(
      'Posições indisponíveis',
    );
  });
});
