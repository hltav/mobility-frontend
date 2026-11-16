import { TestBed } from '@angular/core/testing';
import type { DivIconOptions, LatLngExpression, PolylineOptions, PopupOptions } from 'leaflet';
import { TEST_LINES, TEST_STOPS } from '../../../../testing/fixtures/transit.fixture';
import { RealTimeBusSchema } from '../../../core/schemas/real-timeBus.schema';
import { MapComponent } from './map.component';

const testBuses = TEST_LINES[0].buses.map((bus) => RealTimeBusSchema.parse(bus));

// Leaflet doubles keep these unit tests independent of tiles, HTTP and layout engines.
const leaflet = vi.hoisted(() => {
  const listeners = new Map<string, () => void>();
  let zoom = 13;
  const map = {
    setView: vi.fn().mockReturnThis(),
    getZoom: vi.fn(() => zoom),
    on: vi.fn((event: string, callback: () => void) => listeners.set(event, callback)),
    off: vi.fn((event: string) => listeners.delete(event)),
    invalidateSize: vi.fn(),
    fitBounds: vi.fn(),
    remove: vi.fn(),
  };
  const marker = vi.fn(() => {
    const events = new Map<string, () => void>();
    return {
      addTo: vi.fn().mockReturnThis(),
      bindPopup: vi.fn<(content: HTMLElement, options: PopupOptions) => void>().mockReturnThis(),
      setPopupContent: vi.fn<(content: HTMLElement) => void>(),
      setLatLng: vi.fn<(position: LatLngExpression) => void>(),
      setIcon: vi.fn<(icon: { options: DivIconOptions }) => void>(),
      setZIndexOffset: vi.fn(),
      closePopup: vi.fn(() => events.get('popupclose')?.()),
      on: vi.fn(function (this: unknown, event: string, callback: () => void) {
        events.set(event, callback);
        return this;
      }),
      getPopup: vi.fn(),
      off: vi.fn((names: string) => names.split(' ').forEach((name) => events.delete(name))),
      fire(event: string) {
        events.get(event)?.();
      },
      remove: vi.fn(),
    };
  });
  const circle = vi.fn(() => ({
    addTo: vi.fn().mockReturnThis(),
    setLatLng: vi.fn<(position: LatLngExpression) => void>(),
    remove: vi.fn(),
  }));
  const divIcon = vi.fn((options: DivIconOptions) => ({ options }));
  const polyline = vi.fn((points: LatLngExpression[], options: PolylineOptions) => ({
    points,
    options,
    addTo: vi.fn().mockReturnThis(),
    bringToBack: vi.fn(),
    remove: vi.fn(),
  }));
  return {
    map,
    marker,
    circle,
    divIcon,
    polyline,
    listeners,
    setZoom(value: number) {
      zoom = value;
      listeners.get('zoomend')?.();
    },
  };
});

vi.mock('leaflet', () => ({
  Icon: { Default: { prototype: {}, mergeOptions: vi.fn() } },
  map: vi.fn(() => leaflet.map),
  control: { zoom: vi.fn(() => ({ addTo: vi.fn() })) },
  tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
  marker: leaflet.marker,
  circle: leaflet.circle,
  divIcon: leaflet.divIcon,
  polyline: leaflet.polyline,
}));

describe('MapComponent bus markers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    leaflet.listeners.clear();
    leaflet.setZoom(13);
    TestBed.configureTestingModule({ imports: [MapComponent] });
  });

  async function render(adaptive = true, compact = false) {
    const fixture = TestBed.createComponent(MapComponent);
    fixture.componentRef.setInput('adaptiveBusMarkers', adaptive);
    fixture.componentRef.setInput('compact', compact);
    fixture.componentRef.setInput('buses', [testBuses[0]]);
    fixture.detectChanges();
    await vi.dynamicImportSettled();
    await fixture.whenStable();
    return fixture;
  }

  function iconContent(options: DivIconOptions | undefined) {
    const content = document.createElement('div');
    if (typeof options?.html === 'string') {
      content.innerHTML = options.html;
    } else if (options?.html instanceof HTMLElement) {
      // Inspect the same element that Leaflet receives; do not stringify/reparse it.
      content.append(options.html);
    } else {
      throw new Error('Expected marker HTML or an HTMLElement.');
    }
    return content;
  }

  function popupElement(value: unknown): HTMLElement {
    if (!(value instanceof HTMLElement)) {
      throw new Error('Expected an HTMLElement as the popup content.');
    }
    return value;
  }

  it('renders a bus SVG and keeps its center anchored as zoom changes', async () => {
    await render();
    const initial = leaflet.divIcon.mock.results[0].value.options;
    expect(initial.iconSize).toEqual([44, 44]);
    const content = iconContent(initial);
    expect(content.firstElementChild).toBe(initial.html);
    expect(content.firstElementChild).toBeInstanceOf(HTMLElement);
    const target = content.querySelector('svg')?.parentElement?.parentElement;
    expect(target?.style.width).toBe('44px');
    expect(target?.style.height).toBe('44px');
    expect(content.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 32 24');
    expect(content.querySelector('svg rect')?.getAttribute('width')).toBe('28');
    expect(content.querySelectorAll('svg circle')).toHaveLength(2);

    for (const [zoom, size] of [
      [0, 22],
      [11, 22],
      [13, 26],
      [14, 28],
      [16, 32],
      [22, 32],
    ]) {
      leaflet.setZoom(zoom);
      const options = leaflet.divIcon.mock.results.at(-1)?.value.options;
      expect(options?.iconSize).toEqual([44, 44]);
      expect(options?.iconAnchor).toEqual([22, 22]);
      const visual = iconContent(options).querySelector('svg')?.parentElement;
      expect(visual?.style.width).toBe(`${size}px`);
      expect(visual?.style.height).toBe(`${size}px`);
    }
    expect(leaflet.marker).toHaveBeenCalledOnce();
    expect(leaflet.circle).toHaveBeenCalledOnce();
  });

  it('does not replace icons when the zoom stays at the same bounded size', async () => {
    await render();
    leaflet.setZoom(16);
    const marker = leaflet.marker.mock.results[0].value;
    marker.setIcon.mockClear();
    leaflet.setZoom(18);
    leaflet.setZoom(22);
    expect(marker.setIcon).not.toHaveBeenCalled();
  });

  it('updates coordinates and popup on the same marker after a zoom change', async () => {
    const fixture = await render();
    const marker = leaflet.marker.mock.results[0].value;
    const circle = leaflet.circle.mock.results[0].value;
    leaflet.setZoom(15);
    // Reuse existing unit fixtures, keeping the original vehicle identity.
    const next = { ...testBuses[1], prefix: testBuses[0].prefix };
    fixture.componentRef.setInput('buses', [next]);
    fixture.detectChanges();
    expect(leaflet.marker).toHaveBeenCalledOnce();
    expect(leaflet.circle).toHaveBeenCalledOnce();
    expect(marker.setLatLng).toHaveBeenLastCalledWith([next.lat, next.lng]);
    expect(circle.setLatLng).toHaveBeenLastCalledWith([next.lat, next.lng]);
    expect(marker.setPopupContent).toHaveBeenCalledOnce();
    expect(marker.remove).not.toHaveBeenCalled();

    fixture.componentRef.setInput('buses', []);
    fixture.detectChanges();
    expect(marker.remove).toHaveBeenCalledOnce();
    expect(circle.remove).toHaveBeenCalledOnce();
  });

  it('creates newly arriving vehicles at the current zoom size', async () => {
    const fixture = await render();
    leaflet.setZoom(15);
    fixture.componentRef.setInput('buses', testBuses.slice(0, 2));
    fixture.detectChanges();
    expect(leaflet.marker).toHaveBeenCalledTimes(2);
    const options = leaflet.divIcon.mock.results.at(-1)?.value.options;
    expect(options?.iconSize).toEqual([44, 44]);
    expect(iconContent(options).querySelector('svg')?.parentElement?.style.width).toBe('30px');
  });

  it('keeps a fixed visual size when adaptive sizing is disabled', async () => {
    await render(false);
    const options = leaflet.divIcon.mock.results[0].value.options;
    expect(options.iconSize).toEqual([44, 44]);
    expect(iconContent(options).querySelector('svg')?.parentElement?.style.width).toBe('26px');
    leaflet.setZoom(18);
    expect(leaflet.marker.mock.results[0].value.setIcon).not.toHaveBeenCalled();
    expect(leaflet.divIcon).toHaveBeenCalledOnce();
  });

  it('uses the same bus drawing in both contexts with a smaller compact visual', async () => {
    const general = await render();
    const generalSvg = iconContent(
      leaflet.divIcon.mock.results.at(-1)?.value.options,
    ).querySelector('svg')?.outerHTML;
    expect(generalSvg).toBeDefined();
    general.destroy();
    await render(true, true);
    const compactOptions = leaflet.divIcon.mock.results.at(-1)?.value.options;
    expect(iconContent(compactOptions).querySelector('svg')?.outerHTML).toBe(generalSvg);

    for (const [zoom, size] of [
      [0, 18],
      [11, 18],
      [13, 20],
      [16, 23],
      [17, 24],
      [22, 24],
    ]) {
      leaflet.setZoom(zoom);
      const options = leaflet.divIcon.mock.results.at(-1)?.value.options;
      expect(options?.iconSize).toEqual([44, 44]);
      expect(options?.iconAnchor).toEqual([22, 22]);
      expect(iconContent(options).querySelector('svg')?.parentElement?.style.width).toBe(
        `${size}px`,
      );
    }
  });

  it.each([
    { compact: false, weight: 6, opacity: 0.85 },
    { compact: true, weight: 3, opacity: 0.75 },
  ])(
    'styles the route for compact=$compact without changing its geometry',
    async ({ compact, weight, opacity }) => {
      const fixture = await render(true, compact);
      const points = TEST_STOPS.map(({ lat, lng }) => ({ lat, lng }));
      fixture.componentRef.setInput('routePoints', points);
      fixture.detectChanges();
      expect(leaflet.polyline).toHaveBeenLastCalledWith(
        points.map(({ lat, lng }) => [lat, lng]),
        expect.objectContaining({ weight, opacity, color: '#1447e6' }),
      );
      expect(leaflet.polyline.mock.results.at(-1)?.value.bringToBack).toHaveBeenCalledOnce();
    },
  );

  it('detaches the zoom handler before destroying the map', async () => {
    const fixture = await render();
    fixture.destroy();
    expect(leaflet.map.off).toHaveBeenCalledWith('zoomend', expect.any(Function));
    expect(leaflet.map.remove).toHaveBeenCalledOnce();
    leaflet.setZoom(18);
    expect(leaflet.marker.mock.results[0].value.setIcon).not.toHaveBeenCalled();
  });

  it.each([false, true])('selects and clears a bus in compact=%s', async (compact) => {
    await render(true, compact);
    const marker = leaflet.marker.mock.results[0].value;
    const initial = leaflet.divIcon.mock.results[0].value.options;
    const baseShadow = iconContent(initial).querySelector('svg')?.parentElement?.style.boxShadow;
    marker.fire('popupopen');
    expect(marker.setZIndexOffset).toHaveBeenLastCalledWith(1000);
    const selected = marker.setIcon.mock.lastCall?.[0].options;
    const visual = iconContent(selected).querySelector('svg')?.parentElement;
    expect(visual?.style.boxShadow).not.toBe(baseShadow);
    expect(visual?.style.width).toBe(compact ? '20px' : '26px');
    expect(selected?.iconSize).toEqual([44, 44]);
    expect(selected?.iconAnchor).toEqual([22, 22]);
    expect(marker.bindPopup).toHaveBeenCalledWith(expect.any(HTMLElement), { autoPan: false });
    marker.fire('popupclose');
    expect(marker.setZIndexOffset).toHaveBeenLastCalledWith(0);
    expect(marker.closePopup).not.toHaveBeenCalled();
    const cleared = marker.setIcon.mock.lastCall?.[0].options;
    expect(iconContent(cleared).querySelector('svg')?.parentElement?.style.boxShadow).toBe(
      baseShadow,
    );
  });

  it.each([false, true])('preserves selection and observation during updates in compact=%s without moving the map', async (compact) => {
    const fixture = await render(true, compact);
    const marker = leaflet.marker.mock.results[0].value;
    marker.fire('popupopen');
    const selectedShadow = iconContent(
      marker.setIcon.mock.lastCall?.[0].options,
    ).querySelector('svg')?.parentElement?.style.boxShadow;
    leaflet.map.setView.mockClear();
    leaflet.map.fitBounds.mockClear();
    const next = { ...testBuses[1], prefix: testBuses[0].prefix };
    fixture.componentRef.setInput('buses', [next]);
    fixture.detectChanges();
    expect(leaflet.marker).toHaveBeenCalledOnce();
    expect(marker.setLatLng).toHaveBeenLastCalledWith([next.lat, next.lng]);
    const popup = popupElement(marker.setPopupContent.mock.lastCall?.[0]);
    expect(popup?.querySelector('strong')?.textContent).toBe(`Prefixo: ${next.prefix}`);
    expect(popup?.textContent).toContain(next.status === 'moving' ? 'Em movimento' : 'Parado');
    expect(popup?.querySelector('time')?.dateTime).toBe(next.observed_at);
    expect(leaflet.map.setView).not.toHaveBeenCalled();
    expect(leaflet.map.fitBounds).not.toHaveBeenCalled();
    leaflet.setZoom(14);
    expect(
      iconContent(marker.setIcon.mock.lastCall?.[0].options).querySelector('svg')?.parentElement
        ?.style.boxShadow,
    ).toBe(selectedShadow);
  });

  it.each([false, true])('omits unavailable observation time in compact=%s', async (compact) => {
    const fixture = await render(true, compact);
    const bus = { ...testBuses[0] };
    delete bus.observed_at;
    fixture.componentRef.setInput('buses', [bus]);
    fixture.detectChanges();
    const marker = leaflet.marker.mock.results[0].value;
    expect(popupElement(marker.setPopupContent.mock.lastCall?.[0]).querySelector('time')).toBeNull();
  });

  it('clears selection when a bus disappears or its line context changes', async () => {
    const fixture = await render();
    const marker = leaflet.marker.mock.results[0].value;
    marker.fire('popupopen');
    fixture.componentRef.setInput('fitKey', 'another-line');
    fixture.detectChanges();
    expect(marker.closePopup).toHaveBeenCalledOnce();
    expect(marker.setZIndexOffset).toHaveBeenLastCalledWith(0);
    marker.fire('popupopen');
    fixture.componentRef.setInput('buses', []);
    fixture.detectChanges();
    expect(marker.closePopup).toHaveBeenCalledTimes(2);
    expect(marker.off).toHaveBeenCalledWith('popupopen popupclose');
    expect(marker.remove).toHaveBeenCalledOnce();
    marker.setIcon.mockClear();
    marker.fire('popupopen');
    expect(marker.setIcon).not.toHaveBeenCalled();
    fixture.componentRef.setInput('buses', [testBuses[0]]);
    fixture.detectChanges();
    expect(leaflet.marker).toHaveBeenCalledTimes(2);
    expect(leaflet.marker.mock.results[1].value.setZIndexOffset).not.toHaveBeenCalled();
  });

  it('switches between vehicles without recreating markers', async () => {
    const fixture = await render();
    fixture.componentRef.setInput('buses', testBuses.slice(0, 2));
    fixture.detectChanges();
    const first = leaflet.marker.mock.results[0].value;
    const second = leaflet.marker.mock.results[1].value;
    first.fire('popupopen');
    second.fire('popupopen');
    expect(first.closePopup).toHaveBeenCalledOnce();
    expect(first.setZIndexOffset).toHaveBeenLastCalledWith(0);
    expect(second.setZIndexOffset).toHaveBeenLastCalledWith(1000);
    expect(leaflet.marker).toHaveBeenCalledTimes(2);
  });

  it('isolates selection between map instances and releases marker handlers on destruction', async () => {
    const general = await render();
    const first = leaflet.marker.mock.results[0].value;
    const compact = await render(true, true);
    const second = leaflet.marker.mock.results[1].value;
    first.fire('popupopen');
    expect(second.setIcon).not.toHaveBeenCalled();
    second.fire('popupopen');
    expect(first.closePopup).not.toHaveBeenCalled();
    general.destroy();
    expect(first.off).toHaveBeenCalledWith('popupopen popupclose');
    expect(second.closePopup).not.toHaveBeenCalled();
    first.setIcon.mockClear();
    first.fire('popupopen');
    expect(first.setIcon).not.toHaveBeenCalled();
    compact.destroy();
    expect(second.closePopup).toHaveBeenCalledOnce();
  });

  it('reuses the associated line and exposes accessible details without claiming a vehicle direction', async () => {
    const fixture = await render();
    fixture.componentRef.setInput('fitKey', TEST_LINES[0].database_id);
    fixture.componentRef.setInput('popupLine', TEST_LINES[0]);
    fixture.detectChanges();
    const marker = leaflet.marker.mock.results[0].value;
    const popup = popupElement(marker.setPopupContent.mock.lastCall?.[0]);
    expect(popup?.querySelector('h3')?.textContent).toBe(
      `Linha ${TEST_LINES[0].code} • ${TEST_LINES[0].name}`,
    );
    expect(popup?.getAttribute('aria-label')).toBe(`Detalhes do ônibus ${testBuses[0].prefix}`);
    expect(popup?.querySelector('a')?.getAttribute('href')).toBe(
      `/lines/${TEST_LINES[0].database_id}`,
    );
    expect(popup?.querySelector('a')?.getAttribute('aria-label')).toContain(TEST_LINES[0].code);
    expect(popup?.querySelector('time')?.dateTime).toBe(testBuses[0].observed_at);
    expect(popup?.textContent).toContain('Sentido do veículo não informado.');
    expect(popup?.textContent).not.toContain('Origem:');
    expect(popup?.textContent).not.toContain('Destino:');
    expect(leaflet.marker).toHaveBeenCalledOnce();
  });

  it('omits line claims and links when the line identity does not match the map', async () => {
    const fixture = await render();
    fixture.componentRef.setInput('popupLine', TEST_LINES[0]);
    fixture.componentRef.setInput('fitKey', TEST_LINES[1].database_id);
    fixture.detectChanges();
    const popup = popupElement(
      leaflet.marker.mock.results[0].value.setPopupContent.mock.lastCall?.[0],
    );
    expect(popup?.querySelector('h3')).toBeNull();
    expect(popup?.querySelector('a')).toBeNull();
    expect(popup?.querySelector('strong')?.textContent).toBe(`Prefixo: ${testBuses[0].prefix}`);
  });

  it.each([
    { compact: true, maxWidth: 190, maxHeight: 88 },
    { compact: false, maxWidth: 248, maxHeight: 124 },
  ])('bounds the themed popup in compact=$compact without panning', async ({ compact, maxWidth, maxHeight }) => {
    const fixture = await render(true, compact);
    const marker = leaflet.marker.mock.results[0].value;
    const container: HTMLElement = fixture.nativeElement.querySelector('div');
    Object.defineProperties(container, {
      clientWidth: { value: 320 },
      clientHeight: { value: 196 },
    });
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 196));
    const element = document.createElement('div');
    element.innerHTML = `
      <div class="leaflet-popup-content-wrapper"><div class="leaflet-popup-content"></div></div>
      <div class="leaflet-popup-tip"></div><a class="leaflet-popup-close-button"></a>
    `;
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(-20, -60, 280, 180));
    const options: PopupOptions = { autoPan: false };
    const update = vi.fn();
    marker.getPopup.mockReturnValue({ options, getElement: () => element, update });
    leaflet.map.setView.mockClear();
    marker.fire('popupopen');
    expect(options.maxWidth).toBe(maxWidth);
    expect(options.maxHeight).toBe(maxHeight);
    expect(options.autoPan).toBe(false);
    expect(element.style.translate).toBe('28px 68px');
    expect(
      element.querySelector<HTMLElement>('.leaflet-popup-content-wrapper')?.style.background,
    ).toBe('var(--bg-card)');
    expect(
      element.querySelector('.leaflet-popup-close-button')?.getAttribute('aria-label'),
    ).toBe('Encerrar seleção do ônibus');
    expect(element.querySelector<HTMLElement>('.leaflet-popup-content')?.tabIndex).toBe(0);
    expect(element.querySelector<HTMLElement>('.leaflet-popup-content')?.style.margin).toBe(
      compact ? '6px 10px' : '13px 24px',
    );
    expect(update).toHaveBeenCalledOnce();
    expect(leaflet.map.setView).not.toHaveBeenCalled();
  });

  it.each([false, true])('shares real line and vehicle data with a compact=%s presentation', async (compact) => {
    const fixture = await render(true, compact);
    const line = { ...TEST_LINES[0], name: 'Nome completo da linha sem substituir por destino' };
    fixture.componentRef.setInput('fitKey', line.database_id);
    fixture.componentRef.setInput('popupLine', line);
    fixture.detectChanges();
    const marker = leaflet.marker.mock.results[0].value;
    const popup = popupElement(marker.setPopupContent.mock.lastCall?.[0]);
    expect(popup?.querySelector('h3')?.textContent).toBe(`Linha ${line.code} • ${line.name}`);
    expect(popup?.querySelector('strong')?.textContent).toBe(`Prefixo: ${testBuses[0].prefix}`);
    expect(popup?.textContent).toContain(testBuses[0].status === 'moving' ? 'Em movimento' : 'Parado');
    const time = popup?.querySelector('time');
    expect(time?.dateTime).toBe(testBuses[0].observed_at);
    expect(time?.getAttribute('aria-label')).toContain('Última observação:');
    expect(popup?.textContent).toContain(compact ? 'Sentido não informado.' : 'Sentido do veículo não informado.');
    expect(popup?.textContent).not.toContain('Origem:');
    expect(popup?.textContent).not.toContain('Destino:');
    expect(popup?.querySelector('a')?.getAttribute('href')).toBe(`/lines/${line.database_id}`);
    expect(popup?.querySelector('a')?.style.minHeight).toBe('44px');
    if (compact) {
      const name = popup?.querySelector('h3 span');
      expect(name?.getAttribute('title')).toBe(line.name);
      expect(popup?.querySelector<HTMLElement>('h3 span')?.style.textOverflow).toBe('ellipsis');
      expect(time?.textContent).toContain('Obs.:');
      expect(popup?.style.fontSize).toBe('11px');
    } else {
      expect(time?.textContent).toContain('Última observação:');
      expect(popup?.style.fontSize).toBe('12px');
    }
    expect(leaflet.marker).toHaveBeenCalledOnce();
  });
});
