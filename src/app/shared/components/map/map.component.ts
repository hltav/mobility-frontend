import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  effect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type {
  Circle,
  CircleMarker,
  LatLngExpression,
  Map as LeafletMap,
  Marker,
  Polyline,
  TileLayer,
} from 'leaflet';
import { RealTimeBus } from '../../../core/schemas/real-timeBus.schema';
import { BusLine } from '../../../core/schemas/bus-line.schema';
import { JourneyPattern } from '../../../core/schemas/journey-pattern.schema';
import { BusPopupProgress } from './bus-popup-presentation';
import { journeyLineStringToLeaflet } from './journey-pattern-geometry';

export interface MapPoint {
  lat: number;
  lng: number;
}

@Component({
  selector: 'app-map',
  standalone: true,
  template: `<div
    #mapContainer
    class="w-full overflow-hidden"
    [style.height]="cssHeight()"
    aria-label="Mapa interativo da linha"
  ></div>`,
  styles: [':host{display:block;min-width:0;border-radius:inherit;overflow:hidden}'],
})
export class MapComponent implements OnInit, OnDestroy {
  readonly showZoomControls = input(true);
  readonly adaptiveBusMarkers = input(false);
  readonly compact = input(false);
  readonly fitKey = input<string | number | null>(null);
  readonly busPopupVariant = input<'default' | 'line-details'>('default');
  // Visual opt-in for details maps; other consumers keep their bus popups.
  readonly inlineBusSelection = input(false);
  readonly busProgress = input<BusPopupProgress | null>(null);
  readonly popupLine = input<BusLine | null>(null);
  // Opt-in per-vehicle context for maps containing multiple operational lines.
  readonly popupLines = input<ReadonlyMap<string, BusLine> | null>(null);
  readonly journeyMode = input(false);
  readonly journeyPattern = input<JourneyPattern | null>(null);
  readonly publishedJourneyPattern = input<JourneyPattern | null>(null);
  readonly publishedStopRange = input<readonly [number, number] | null>(null);
  // Undefined keeps selection local to this map; consumers may opt into shared selection.
  readonly selectedBusPrefix = input<string | null | undefined>(undefined);
  readonly selectedBusChange = output<string | null>();
  readonly height = input<number | string>(400);
  readonly cssHeight = computed(() =>
    typeof this.height() === 'number' ? `${this.height()}px` : this.height(),
  );
  readonly focusedPoint = input<MapPoint | null>(null);
  buses = input<RealTimeBus[]>([]);
  routePoints = input<MapPoint[]>([]);
  userPoint = input<MapPoint | null>(null);
  centerLat = input<number>(-23.5505);
  centerLng = input<number>(-46.6333);

  private mapContainer = viewChild<ElementRef>('mapContainer');
  private platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);

  private destroyed = false;
  private resizeObserver?: ResizeObserver;
  private focusMarker?: CircleMarker;
  private map?: LeafletMap;
  private tileLayer?: TileLayer;
  private markers = new Map<string, Marker>();
  private accuracyCircles = new Map<string, Circle>();
  private userMarker?: Marker;
  private routeLine?: Polyline;
  private journeyLine?: Polyline;
  private journeyStops: (CircleMarker | Marker)[] = [];
  private journeyNeedsFit = false;
  private drawnPublishedJourney: JourneyPattern | null = null;
  private L: typeof import('leaflet') | null = null;
  private hasAutoFit = false;
  private hasRouteAutoFit = false;
  private isAutoMoving = false;
  private userMovedMap = false;
  private busIconSize?: number;
  private selectedBusKey: string | null = null;
  private readonly updateSelectedPopup = () => {
    const marker = this.selectedBusKey === null ? undefined : this.markers.get(this.selectedBusKey);
    if (marker) this.constrainPopup(marker);
  };
  private readonly updateBusMarkerSize = () => {
    if (!this.map || !this.L || !this.adaptiveBusMarkers()) return;

    const size = this.getBusIconSize();
    if (size === this.busIconSize) return;
    this.busIconSize = size;
    for (const [key, marker] of this.markers) {
      marker.setIcon(this.createBusIcon(key === this.selectedBusKey));
      this.updateBusMarkerAccessibility(marker, key);
    }
    this.updateSelectedPopup();
  };

  constructor() {
    effect(() => {
      this.fitKey();
      this.clearBusSelection();
      this.hasAutoFit = false;
      this.hasRouteAutoFit = false;
      this.userMovedMap = false;
    });
    effect(() => {
      const point = this.focusedPoint();
      if (this.map && this.L) this.updateFocusedPoint(point);
    });
    effect(() => {
      this.selectedBusPrefix();
      if (this.map && this.L) this.applyBusSelection();
    });
    effect(() => {
      const buses = this.buses();
      this.popupLine();
      this.popupLines();
      this.busPopupVariant();
      this.busProgress();
      if (this.map && this.L) {
        this.updateBuses(buses);
      }
    });

    effect(() => {
      const routePoints = this.routePoints();
      const journeyMode = this.journeyMode();
      if (this.map && this.L) {
        this.updateRoute(journeyMode ? [] : routePoints);
      }
    });
    effect(() => {
      const pattern = this.journeyPattern();
      const published = this.publishedJourneyPattern();
      const active = this.journeyMode();
      const range = this.publishedStopRange();
      if (this.map && this.L) this.updateJourneyPattern(active ? published ?? pattern : null, !!published, range);
    });

    effect(() => {
      const userPoint = this.userPoint();
      if (this.map && this.L) {
        this.updateUserMarker(userPoint);
      }
    });
  }

  async ngOnInit() {
    if (!isPlatformBrowser(this.platformId)) return;

    const leaflet = await import('leaflet');
    if (this.destroyed) return;
    this.L = leaflet;
    this.initMap();
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.resizeObserver?.disconnect();
    this.clearBusSelection(true, false);
    for (const marker of this.markers.values())
      marker.off(this.inlineBusSelection() ? 'popupopen popupclose click' : 'popupopen popupclose');
    this.map?.off('zoomend', this.updateBusMarkerSize);
    this.map?.off('moveend', this.updateSelectedPopup);
    this.map?.remove();
    this.map = undefined;
  }

  zoomIn() {
    this.map?.zoomIn();
  }
  zoomOut() {
    this.map?.zoomOut();
  }

  private initMap() {
    if (!this.L || !this.mapContainer()?.nativeElement) return;

    const L = this.L;

    // Fix ícones do Leaflet com Webpack
    delete (L.Icon.Default.prototype as any)._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
    });

    this.map = L.map(this.mapContainer()!.nativeElement, { zoomControl: false }).setView(
      [this.centerLat(), this.centerLng()],
      13,
    );
    if (this.showZoomControls()) L.control.zoom({ position: 'bottomleft' }).addTo(this.map);
    this.map.on('dragstart zoomstart', () => {
      if (!this.isAutoMoving) {
        this.userMovedMap = true;
        this.journeyNeedsFit = false;
      }
    });
    this.map.on('zoomend', this.updateBusMarkerSize);
    this.map.on('moveend', this.updateSelectedPopup);
    this.updateBusMarkerSize();

    this.tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(this.map);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map?.invalidateSize();
        this.fitInitialView();
        this.fitJourneyView();
        this.updateSelectedPopup();
      });
      this.resizeObserver.observe(this.mapContainer()!.nativeElement);
    }
    setTimeout(() => this.map?.invalidateSize(), 0);
    this.updateRoute(this.journeyMode() ? [] : this.routePoints());
    const published = this.publishedJourneyPattern();
    this.updateJourneyPattern(
      this.journeyMode() ? published ?? this.journeyPattern() : null, !!published, this.publishedStopRange(),
    );
    this.updateUserMarker(this.userPoint());
    this.updateBuses(this.buses());
    this.updateFocusedPoint(this.focusedPoint());
  }

  private updateBuses(buses: RealTimeBus[]) {
    if (!this.L || !this.map) return;

    const L = this.L;

    const validBuses = buses.filter((bus) => this.hasValidCoordinates(bus));
    const visibleBusKeys = new Set(validBuses.map((bus) => this.busKey(bus)));
    if (this.selectedBusKey !== null && !visibleBusKeys.has(this.selectedBusKey)) {
      this.clearBusSelection();
    }

    for (const [key, marker] of this.markers) {
      if (!visibleBusKeys.has(key)) {
        marker.off(
          this.inlineBusSelection() ? 'popupopen popupclose click' : 'popupopen popupclose',
        );
        marker.remove();
        this.markers.delete(key);
      }
    }

    for (const [key, circle] of this.accuracyCircles) {
      if (!visibleBusKeys.has(key)) {
        circle.remove();
        this.accuracyCircles.delete(key);
      }
    }

    validBuses.forEach((bus) => {
      const key = this.busKey(bus);
      const position: LatLngExpression = [bus.lat, bus.lng];
      const popup = this.inlineBusSelection() ? null : this.createBusPopup(bus);
      const existingMarker = this.markers.get(key);
      const existingCircle = this.accuracyCircles.get(key);

      if (existingMarker && existingCircle) {
        existingMarker.setLatLng(position);
        if (popup) existingMarker.setPopupContent(popup);
        existingCircle.setLatLng(position);
        if (key === this.selectedBusKey) this.constrainPopup(existingMarker);
        return;
      }

      const marker = L.marker(position, { icon: this.createBusIcon() }).addTo(this.map!);
      if (this.inlineBusSelection()) {
        marker.on('click', () => {
          if (this.selectedBusKey === key) this.clearBusSelection();
          else this.selectBus(key);
        });
      } else if (popup) {
        marker
          .bindPopup(popup, { autoPan: false })
          .on('popupopen', () => this.selectBus(key))
          .on('popupclose', () => {
            if (this.selectedBusKey === key) this.clearBusSelection(false);
          });
      }
      const circle = L.circle(position, {
        radius: 80,
        color: '#2563eb',
        weight: 1,
        fillColor: '#2563eb',
        fillOpacity: 0.1,
      }).addTo(this.map!);

      this.markers.set(key, marker);
      this.updateBusMarkerAccessibility(marker, key);
      this.accuracyCircles.set(key, circle);
    });

    this.map.invalidateSize();
    this.fitInitialView();
    this.applyBusSelection();
  }

  private applyBusSelection() {
    const prefix = this.selectedBusPrefix();
    if (prefix === undefined) return;
    if (prefix === null) {
      this.clearBusSelection(true, false);
      return;
    }
    if (prefix === this.selectedBusKey || !this.markers.has(prefix)) return;
    this.selectBus(prefix, false);
    const marker = this.markers.get(prefix);
    if (!this.inlineBusSelection()) marker?.openPopup();
    if (marker) this.constrainPopup(marker);
    const bus = this.buses().find((item) => this.busKey(item) === prefix);
    // Reveal only a new explicit selection; GPS refreshes must preserve the viewport.
    if (bus) this.map?.panInside([bus.lat, bus.lng], { padding: [32, 32] });
  }

  private selectBus(key: string, notify = true) {
    if (this.destroyed || this.selectedBusKey === key || !this.markers.has(key)) return;
    this.clearBusSelection(true, false);
    this.selectedBusKey = key;
    const marker = this.markers.get(key);
    marker?.setIcon(this.createBusIcon(true));
    marker?.setZIndexOffset(1000);
    if (marker) this.updateBusMarkerAccessibility(marker, key);
    if (marker) this.constrainPopup(marker);
    if (notify) this.selectedBusChange.emit(key);
  }

  private updateBusMarkerAccessibility(marker: Marker, key: string) {
    if (!this.inlineBusSelection()) return;
    const element = marker.getElement();
    element?.setAttribute('aria-pressed', String(key === this.selectedBusKey));
    element?.setAttribute(
      'aria-label',
      `Ônibus ${key}${key === this.selectedBusKey ? ' selecionado' : ''}`,
    );
  }

  private createBusPopup(bus: RealTimeBus) {
    const compact = this.compact();
    const popup = this.document.createElement('section');
    popup.setAttribute('aria-label', `Detalhes do ônibus ${bus.prefix}`);
    Object.assign(popup.style, {
      font: compact ? '11px/1.3 sans-serif' : '12px/1.4 sans-serif',
      color: 'var(--text-main)',
      background: 'var(--bg-card)',
      overflowWrap: 'anywhere',
    });
    const vehicleLine = this.popupLines()?.get(this.busKey(bus));
    const line = vehicleLine ?? this.popupLine();
    const lineId = line?.database_id;
    const associated =
      line &&
      lineId != null &&
      Number.isInteger(lineId) &&
      lineId > 0 &&
      (vehicleLine != null || lineId === this.fitKey());
    if (associated && this.busPopupVariant() === 'line-details')
      return this.createDetailsBusPopup(bus, line);
    if (associated) {
      const heading = this.document.createElement('h3');
      heading.textContent = `Linha ${line.code} • ${compact ? '' : line.name}`;
      Object.assign(heading.style, {
        fontSize: compact ? '12px' : '13px',
        margin: compact ? '0 18px 3px 0' : '0 24px 6px 0',
      });
      if (compact) {
        const name = this.document.createElement('span');
        name.textContent = line.name;
        name.title = line.name;
        Object.assign(name.style, {
          minWidth: '0',
          flex: '1',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontWeight: '400',
        });
        Object.assign(heading.style, { display: 'flex', whiteSpace: 'nowrap', gap: '3px' });
        heading.append(name);
      }
      popup.append(heading);
    }
    const title = this.document.createElement('strong');
    title.textContent = `Prefixo: ${bus.prefix}`;
    const description = this.document.createElement('p');
    const movement = bus.status === 'moving' ? 'Em movimento' : 'Parado';
    description.textContent = compact ? movement : `${movement} • Posição aproximada`;
    description.style.margin = compact ? '2px 0' : '4px 0';
    popup.append(title, description);
    if (associated) {
      const direction = this.document.createElement('p');
      direction.textContent = compact
        ? 'Sentido não informado.'
        : 'Sentido do veículo não informado.';
      Object.assign(direction.style, {
        margin: compact ? '2px 0' : '4px 0',
        color: 'var(--text-muted)',
        fontSize: compact ? '10px' : '12px',
      });
      popup.append(direction);
    }
    if (bus.observed_at) {
      const observed = new Date(bus.observed_at);
      if (Number.isFinite(observed.getTime())) {
        const time = this.document.createElement('time');
        time.dateTime = bus.observed_at;
        const fullObservation = `Última observação: ${observed.toLocaleString('pt-BR')}`;
        time.textContent = compact
          ? `Obs.: ${observed.toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}`
          : fullObservation;
        time.setAttribute('aria-label', fullObservation);
        time.title = fullObservation;
        time.style.display = 'block';
        popup.append(time);
      }
    }
    if (associated) {
      const link = this.document.createElement('a');
      link.href = `/lines/${lineId}`;
      link.textContent = compact ? 'Detalhes da linha' : 'Abrir detalhes da linha';
      link.setAttribute('aria-label', `Abrir detalhes da linha ${line.code}`);
      Object.assign(link.style, {
        display: 'flex',
        alignItems: 'center',
        minHeight: '44px',
        color: 'var(--text-main)',
        textDecoration: 'underline',
      });
      popup.append(link);
    }
    return popup;
  }

  private createDetailsBusPopup(bus: RealTimeBus, line: BusLine) {
    const popup = this.document.createElement('section');
    popup.className = 'bus-popup-details';
    popup.setAttribute('aria-label', `Linha ${line.code}`);
    Object.assign(popup.style, {
      color: 'var(--text-main)',
      font: '11px/1.35 sans-serif',
      overflowWrap: 'anywhere',
      minWidth: '0',
    });
    const add = (tag: 'h3' | 'p', text: string) => {
      const element = this.document.createElement(tag);
      element.textContent = text;
      Object.assign(element.style, { margin: '2px 0', fontSize: tag === 'h3' ? '13px' : '11px' });
      popup.append(element);
      return element;
    };
    add('h3', line.code).style.paddingRight = '16px';
    const name = add('p', line.name);
    Object.assign(name.style, { color: 'var(--text-muted)', fontSize: '10px' });
    if (bus.speed_kmh != null || bus.status === 'stopped')
      add('p', bus.speed_kmh != null ? (bus.speed_kmh > 0 ? 'Em movimento' : 'Parado') : 'Parado');
    const view = this.busProgress();
    const pattern = this.journeyPattern();
    const associated =
      view &&
      view.vehiclePrefix === bus.prefix &&
      view.lineId === line.database_id &&
      view.feedVersionId === pattern?.feed_version_id &&
      view.patternId === pattern?.pattern_id;
    if (associated && view.direction) add('p', view.direction);
    add('p', associated ? view.label : 'Próxima parada não identificada');
    if (associated && view.distance) add('p', view.distance);
    const style = this.document.createElement('style');
    // Leaflet creates these nodes outside Angular's template styling scope.
    style.textContent =
      '.leaflet-popup-content.line-details-popup-content{scrollbar-width:none;-ms-overflow-style:none}.leaflet-popup-content.line-details-popup-content::-webkit-scrollbar{display:none}';
    popup.append(style);
    return popup;
  }

  private constrainPopup(marker: Marker) {
    const popup = marker.getPopup();
    const element = popup?.getElement();
    const container: HTMLElement | undefined = this.mapContainer()?.nativeElement;
    if (!popup || !element || !container) return;
    const wrapper = element.querySelector<HTMLElement>('.leaflet-popup-content-wrapper');
    const tip = element.querySelector<HTMLElement>('.leaflet-popup-tip');
    const content = element.querySelector<HTMLElement>('.leaflet-popup-content');
    const close = element.querySelector<HTMLElement>('.leaflet-popup-close-button');
    for (const surface of [wrapper, tip]) {
      if (surface) {
        surface.style.background = 'var(--bg-card)';
        surface.style.color = 'var(--text-main)';
      }
    }
    if (close) {
      close.style.color = 'var(--text-main)';
      close.setAttribute('aria-label', 'Encerrar seleção do ônibus');
    }
    if (!container.clientWidth || !container.clientHeight) return;
    const compact = this.compact();
    popup.options.maxWidth = Math.max(
      80,
      Math.min(compact ? 190 : 260, container.clientWidth - (compact ? 48 : 72)),
    );
    popup.options.minWidth = Math.min(120, popup.options.maxWidth);
    popup.options.maxHeight = compact
      ? Math.max(44, Math.min(96, Math.floor(container.clientHeight * 0.45)))
      : Math.max(44, container.clientHeight - 72);
    if (content) {
      const details = this.busPopupVariant() === 'line-details';
      content.classList.toggle('line-details-popup-content', details);
      content.style.margin = details ? '5px 9px' : compact ? '6px 10px' : '13px 24px';
      content.style.scrollbarWidth = details ? 'none' : '';
      content.style.overflowY = 'auto';
      content.tabIndex = 0;
    }
    element.style.translate = '0px 0px';
    popup.update();
    const bounds = container.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const dx = Math.max(bounds.left + 8 - rect.left, Math.min(0, bounds.right - 8 - rect.right));
    const dy = Math.max(bounds.top + 8 - rect.top, Math.min(0, bounds.bottom - 8 - rect.bottom));
    element.style.translate = `${dx}px ${dy}px`;
    const tipContainer = element.querySelector<HTMLElement>('.leaflet-popup-tip-container');
    if (tipContainer) tipContainer.style.visibility = dx || dy ? 'hidden' : '';
  }

  private clearBusSelection(closePopup = true, notify = true) {
    const key = this.selectedBusKey;
    this.selectedBusKey = null;
    if (key === null) return;
    const marker = this.markers.get(key);
    marker?.setIcon(this.createBusIcon());
    marker?.setZIndexOffset(0);
    if (marker) this.updateBusMarkerAccessibility(marker, key);
    if (closePopup) marker?.closePopup();
    if (notify && !this.destroyed) this.selectedBusChange.emit(null);
  }

  private updateRoute(routePoints: MapPoint[]) {
    if (!this.L || !this.map) return;

    this.routeLine?.remove();
    this.routeLine = undefined;
    if (this.journeyMode()) return;

    const validRoutePoints = routePoints.filter((point) => this.hasValidPoint(point));

    if (validRoutePoints.length < 2) {
      this.fitInitialView();
      return;
    }

    this.routeLine = this.L.polyline(
      validRoutePoints.map((point) => [point.lat, point.lng]),
      {
        color: '#1447e6',
        weight: this.compact() ? 3 : 6,
        opacity: this.compact() ? 0.75 : 0.85,
        lineCap: 'round',
        lineJoin: 'round',
      },
    ).addTo(this.map);
    this.routeLine.bringToBack();

    if (!this.userMovedMap && !this.hasRouteAutoFit) {
      this.hasAutoFit = false;
      this.hasRouteAutoFit = true;
    }
    this.fitInitialView();
  }

  private updateJourneyPattern(
    pattern: JourneyPattern | null,
    published: boolean,
    range: readonly [number, number] | null,
  ) {
    if (!this.map || !this.L) return;
    if (published && pattern && this.drawnPublishedJourney === pattern) {
      this.journeyStops.forEach((stop) => stop.remove());
      this.journeyStops = this.drawPublishedStopMarkers(pattern.stops, this.L, this.map, range);
      return;
    }
    this.drawnPublishedJourney = published ? pattern : null;
    this.journeyLine?.remove();
    this.journeyLine = undefined;
    this.journeyStops.forEach((stop) => stop.remove());
    this.journeyStops = [];
    this.journeyNeedsFit = false;
    if (!pattern) return;
    if (pattern.geometry_status === 'valid' && pattern.geometry) {
      this.journeyLine = this.L.polyline(journeyLineStringToLeaflet(pattern.geometry), {
        color: '#1447e6',
        weight: this.compact() ? 3 : 6,
        opacity: 0.85,
      }).addTo(this.map);
      this.journeyLine.bringToBack();
    }
    this.journeyStops = published
      ? this.drawPublishedStopMarkers(pattern.stops, this.L, this.map, range)
      : pattern.stops.map((stop) => {
          const marker = this.L!.circleMarker([stop.lat, stop.lng], {
            radius: 4,
            weight: 2,
            color: '#1447e6',
            fill: true,
            fillColor: '#fff',
            fillOpacity: 1,
          }).addTo(this.map!);
          const label = this.document.createElement('span');
          label.textContent = `${stop.pattern_sequence} — ${stop.name}`;
          return marker.bindTooltip(label);
        });
    this.journeyNeedsFit = true;
    this.fitJourneyView();
  }

  private drawPublishedStopMarkers(
    stops: JourneyPattern['stops'],
    leaflet: typeof import('leaflet'),
    map: LeafletMap,
    range: readonly [number, number] | null,
  ): Marker[] {
    const diameter = 26;
    const groups = new Map<string, { point: [number, number]; circles: HTMLDivElement }>();
    stops.forEach((stop, index) => {
      if (range && (stop.pattern_sequence < range[0] || stop.pattern_sequence > range[1])) return;
      const key = `${stop.lat},${stop.lng}`;
      let group = groups.get(key);
      if (!group) {
        const circles = this.document.createElement('div');
        circles.style.display = 'flex';
        group = { point: [stop.lat, stop.lng], circles };
        groups.set(key, group);
      }

      const circle = this.document.createElement('span');
      circle.textContent = String(stop.pattern_sequence);
      const first = index === 0;
      const last = index === stops.length - 1;
      Object.assign(circle.style, {
        boxSizing: 'border-box',
        display: 'grid',
        placeItems: 'center',
        width: `${diameter}px`,
        height: `${diameter}px`,
        border: last ? '2px dashed white' : '2px solid white',
        borderRadius: '50%',
        background: last ? '#a94300' : first ? '#4B8501' : '#1447e6',
        color: 'white',
        font: '700 12px/1 system-ui, sans-serif',
        fontVariantNumeric: 'tabular-nums',
      });
      group.circles.append(circle);
    });

    return Array.from(groups.values(), ({ point, circles }) => {
      // Center coincident occurrences together on their original geographic point.
      const width = diameter * circles.childElementCount;
      const icon = leaflet.divIcon({
        className: 'gtfs-preview-stop',
        html: circles,
        iconSize: [width, diameter],
        iconAnchor: [width / 2, diameter / 2],
      });
      return leaflet.marker(point, {
        icon, pane: 'shadowPane', interactive: false, keyboard: false,
      }).addTo(map);
    });
  }

  private fitJourneyView() {
    if (!this.map || !this.journeyNeedsFit || !this.journeyLine) return;
    const container: HTMLElement | undefined = this.mapContainer()?.nativeElement;
    if (!container?.clientWidth || !container.clientHeight) return;
    this.journeyNeedsFit = false;
    this.isAutoMoving = true;
    this.map.fitBounds(this.journeyLine.getBounds(), {
      padding: [12, 12],
      maxZoom: 16,
      animate: false,
    });
    this.isAutoMoving = false;
  }

  private updateUserMarker(userPoint: MapPoint | null) {
    if (!this.L || !this.map) return;

    this.userMarker?.remove();
    this.userMarker = undefined;

    if (!userPoint || !this.hasValidPoint(userPoint)) return;

    this.userMarker = this.L.marker([userPoint.lat, userPoint.lng], {
      icon: this.L.divIcon({
        html: `
          <div style="
            width: 22px;
            height: 22px;
            background: #10b981;
            border: 3px solid white;
            border-radius: 999px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.35);
          "></div>
        `,
        className: '',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
    })
      .addTo(this.map)
      .bindPopup('Sua localização aproximada');
    this.map.setView([userPoint.lat, userPoint.lng], Math.max(this.map.getZoom(), 15), {
      animate: false,
    });
  }

  private updateFocusedPoint(point: MapPoint | null) {
    if (!this.map || !this.L) return;
    this.focusMarker?.remove();
    this.focusMarker = undefined;
    if (!point || !this.hasValidPoint(point)) return;
    this.focusMarker = this.L.circleMarker([point.lat, point.lng], {
      radius: 8,
      color: '#fff',
      weight: 3,
      fillColor: '#14b8a6',
      fillOpacity: 1,
    })
      .addTo(this.map)
      .bindTooltip('Parada selecionada');
    this.map.setView([point.lat, point.lng], Math.max(this.map.getZoom(), 16), { animate: false });
  }

  private fitInitialView() {
    if (this.journeyMode()) return;
    if (!this.L || !this.map || this.hasAutoFit || this.userMovedMap) return;

    const container = this.mapContainer()?.nativeElement;
    if (!container?.clientWidth || !container.clientHeight) return;

    const layers = [
      ...this.markers.values(),
      ...(this.routeLine ? [this.routeLine] : []),
      ...(this.userMarker ? [this.userMarker] : []),
    ];

    if (layers.length === 0) return;

    const group = this.L.featureGroup(layers);
    const bounds = group.getBounds();
    this.isAutoMoving = true;

    if (layers.length === 1 && this.markers.size === 1) {
      const firstMarker = [...this.markers.values()][0];
      this.map.setView(firstMarker.getLatLng(), 16, { animate: false });
    } else {
      this.map.fitBounds(bounds.pad(0.2), { maxZoom: 16, animate: false });
    }

    this.hasAutoFit = true;
    setTimeout(() => {
      this.isAutoMoving = false;
    }, 0);
  }

  private createBusIcon(selected = false) {
    const size = this.getBusIconSize();
    // Visual size follows context/zoom; the centered touch target stays at 44 px.
    const target = this.document.createElement('div');
    Object.assign(target.style, {
      width: '44px',
      height: '44px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    });
    const visual = this.document.createElement('div');
    Object.assign(visual.style, {
      boxSizing: 'border-box',
      pointerEvents: 'none',
      background: selected && this.inlineBusSelection() ? '#4B8501' : '#2563eb',
      border: '2px solid white',
      borderRadius: '50%',
      width: `${size}px`,
      height: `${size}px`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: selected
        ? '0 0 0 3px #0f172a, 0 0 0 5px white, 0 2px 8px rgba(0,0,0,0.3)'
        : '0 2px 8px rgba(0,0,0,0.3)',
    });
    // Static SVG only; external data is never interpolated into this markup.
    visual.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 32 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="2" y="4" width="28" height="13" rx="2"/>
        <path d="M3 11h26M9 5v6M15 5v6M21 5v6M25 5v12"/>
        <circle cx="8" cy="17" r="2.5" fill="#2563eb"/>
        <circle cx="22" cy="17" r="2.5" fill="#2563eb"/>
      </svg>
    `;
    target.append(visual);
    return this.L!.divIcon({
      html: target,
      className: '',
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
  }

  private getBusIconSize() {
    const zoomDelta = this.adaptiveBusMarkers() ? (this.map?.getZoom() ?? 13) - 13 : 0;
    return this.compact()
      ? Math.min(24, Math.max(18, 20 + zoomDelta))
      : Math.min(32, Math.max(22, 26 + zoomDelta * 2));
  }

  private busKey(bus: RealTimeBus) {
    return bus.prefix || `${bus.lat}:${bus.lng}`;
  }

  private hasValidCoordinates(bus: RealTimeBus) {
    return this.hasValidPoint(bus);
  }

  private hasValidPoint(point: MapPoint) {
    return (
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng) &&
      point.lat >= -90 &&
      point.lat <= 90 &&
      point.lng >= -180 &&
      point.lng <= 180 &&
      point.lat !== 0 &&
      point.lng !== 0
    );
  }
}
