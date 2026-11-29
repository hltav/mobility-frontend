import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { JourneyStopsComponent } from './journey-stops.component';
import { ThemeService } from '../../core/services/theme.service';
import { PreviewJourneyPatternsResponseSchema } from '../../core/schemas/journey-pattern.schema';
import { StopProgressResponseSchema } from '../../core/schemas/stop-progress.schema';
import { OperationalJourneyPatternsResponseSchema } from '../../core/schemas/journey-pattern.schema';
import { operationalJourneyFixture } from '../../../testing/fixtures/journey-pattern.fixture';
import {
  projectedStopProgressFixture,
  stopProgressFixture,
} from '../../../testing/fixtures/stop-progress.fixture';
import { localRoute971Fixture } from '../../../testing/fixtures/journey-pattern.fixture';

describe('JourneyStopsComponent', () => {
  it('starts expanded and allows independent accessible native stop dropdowns', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern =
      PreviewJourneyPatternsResponseSchema.parse(localRoute971Fixture()).data.patterns[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const main = root.querySelector<HTMLDetailsElement>('.journey-dropdown');
    const items = root.querySelectorAll<HTMLDetailsElement>('.stop-dropdown');
    expect(main?.open).toBe(true);
    expect(items.length).toBe(pattern.stops.length);
    items[0].querySelector('summary')?.click();
    items[1].querySelector('summary')?.click();
    expect(main?.open).toBe(true);
    expect(items[0].open).toBe(true);
    expect(items[1].open).toBe(true);
    items[0].querySelector('summary')?.click();
    expect(items[0].open).toBe(false);
    expect(items[1].open).toBe(true);
    expect(root.textContent).toContain('Sem previsão');
    expect(root.textContent).not.toContain('Perto de você');
    expect(root.textContent).not.toMatch(/Parada \d+|Início do percurso|Fim do percurso/);
    main?.querySelector('summary')?.click();
    expect(main?.open).toBe(false);
    main?.querySelector('summary')?.click();
    expect(main?.open).toBe(true);
    expect(items[1].open).toBe(true);
    fixture.componentRef.setInput('pattern', null);
    fixture.detectChanges();
    expect(root.querySelector('details')).toBeNull();
    fixture.destroy();
  });
  it('counts the inclusive GPS remainder without mutating stops and resets on pattern changes', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const patterns =
      PreviewJourneyPatternsResponseSchema.parse(localRoute971Fixture()).data.patterns;
    const stops = Array.from({ length: 20 }, (_, index) => ({
      ...patterns[0].stops[0],
      name: `Test-only stop ${index + 1}`,
      pattern_sequence: index,
      lat: -23.55 + index * 0.002,
    }));
    const pattern = { ...patterns[0], stops };
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('fix', {
      lat: stops[10].lat,
      lng: stops[10].lng,
      accuracy: 5,
      timestamp: Date.now(),
    });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('h2')?.textContent).toMatch(/10\s+restantes/);
    expect(root.querySelectorAll('li')).toHaveLength(10);
    expect(root.querySelector('h3')?.textContent).toBe(stops[10].name);
    expect(root.querySelectorAll('small')).toHaveLength(1);
    expect(root.querySelector('small')?.textContent).toBe('Perto de você');
    expect(pattern.stops).toHaveLength(20);
    const other = {
      ...patterns[1],
      stops: patterns[1].stops.map((stop) => ({ ...stop, lat: -22 })),
    };
    fixture.componentRef.setInput('pattern', other);
    fixture.detectChanges();
    expect(root.querySelectorAll('li')).toHaveLength(17);
    expect(root.querySelector('h3')?.textContent).toBe(other.stops[0].name);
    expect(root.textContent).not.toContain('Perto de você');
    expect(root.textContent).not.toContain(stops[10].name);
    expect(root.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(true);
    fixture.destroy();
  });
  it('keeps provisional candidates in the full list and slices confirmed occurrences by ID and sequence', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const row = StopProgressResponseSchema.parse(stopProgressFixture()).data.vehicles[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('fix', {
      lat: pattern.stops[1].lat,
      lng: pattern.stops[1].lng,
      accuracy: 5,
      timestamp: Date.now(),
    });
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.componentRef.setInput('vehicleProgress', { ...row, match_status: 'provisional' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('li')).toHaveLength(3);
    expect(root.querySelector('.is-next h3')?.textContent).toBe('Middle');
    expect(root.querySelector('.is-next .journey-stop-content small')).toBeNull();
    expect(root.textContent).not.toContain('Próxima parada provável');
    expect(root.textContent).not.toContain('Perto de você');
    fixture.componentRef.setInput('vehicleProgress', row);
    fixture.detectChanges();
    expect(root.querySelectorAll('li')).toHaveLength(2);
    expect(root.querySelector('h3')?.textContent).toBe('Middle');
    expect(root.querySelector('h2')?.textContent).toMatch(/2\s+restantes/);
    expect(pattern.stops).toHaveLength(3);
    fixture.componentRef.setInput('vehicleProgress', {
      ...row,
      next_stop: { ...row.next_stop, id: 10, pattern_sequence: 35 },
    });
    fixture.detectChanges();
    expect(root.querySelectorAll('li')).toHaveLength(1);
    expect(root.querySelector('h3')?.textContent).toBe('Origin');
    fixture.componentRef.setInput('vehicleProgress', { ...row, pattern_id: 902 });
    fixture.detectChanges();
    expect(root.querySelectorAll('li')).toHaveLength(3);
    expect(root.querySelector('.is-next')).toBeNull();
    fixture.componentRef.setInput('vehicleProgress', { ...row, match_status: 'stale' });
    fixture.detectChanges();
    expect(root.querySelectorAll('li')).toHaveLength(3);
    expect(root.querySelector('.is-next')).toBeNull();
    fixture.destroy();
  });
  it('keeps valid next-stop distances when proportional fractions are absent and clears incompatible patterns', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const row = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    if (!row.previous_stop) throw new Error('Missing fixture previous stop');
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.componentRef.setInput('vehicleProgress', {
      ...row,
      match_status: 'provisional',
      previous_stop: { ...row.previous_stop, progress_fraction: null },
    });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.has-projection')).toBeNull();
    expect(root.querySelector('.vehicle-projection')).toBeNull();
    expect(root.querySelector('.is-next h3')?.textContent).toBe('Middle');
    expect(Array.from(root.querySelectorAll('.stop-distance'), (node) => node.textContent)).toEqual(
      ['350 m', '650 m'],
    );
    expect(pattern.stops).toHaveLength(3);
    fixture.componentRef.setInput('pattern', { ...pattern, pattern_id: 902 });
    fixture.detectChanges();
    expect(root.querySelector('.is-next')).toBeNull();
    expect(root.querySelector('.stop-distance')).toBeNull();
    expect(root.querySelector('.vehicle-projection')).toBeNull();
    expect(root.querySelectorAll('li')).toHaveLength(3);
    fixture.destroy();
  });

  it('renders valid backend projections and metres despite sub-metre noise in upcoming stops', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const raw = projectedStopProgressFixture();
    raw.data.vehicles[0].upcoming_stops[1] = {
      ...raw.data.vehicles[0].upcoming_stops[1],
      progress_fraction: 0.5995,
      distance_remaining_m: 349.5,
    };
    const row = StopProgressResponseSchema.parse(raw).data.vehicles[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('vehicleProgress', { ...row, match_status: 'provisional' });
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.is-next h3')?.textContent).toBe('Middle');
    expect(fixture.componentInstance.distances.get(35)).toBe(349.5);
    expect(Array.from(root.querySelectorAll('.stop-distance'), (node) => node.textContent)).toEqual(
      ['350 m', '350 m'],
    );
    expect(
      parseFloat(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(30);
    expect(row.passage_status).toBe('not_observed');
    fixture.destroy();
  });

  it('renders the projected bus between official stops and updates without closing accordions', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const value = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.componentRef.setInput('vehicleProgress', { ...value, match_status: 'provisional' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const main = root.querySelector<HTMLDetailsElement>('.journey-dropdown');
    const stop = root.querySelector<HTMLDetailsElement>('.stop-dropdown');
    stop?.querySelector('summary')?.click();
    expect(root.querySelectorAll('li:not(.vehicle-segment)')).toHaveLength(3);
    expect(root.querySelector('.vehicle-segment')?.previousElementSibling?.textContent).toContain(
      'Origin',
    );
    expect(
      root.querySelector('.vehicle-segment')?.parentElement?.nextElementSibling?.textContent,
    ).toContain('Middle');
    expect(root.textContent).not.toContain('Posição projetada estimada');
    const projection = root.querySelector('.vehicle-segment');
    expect(projection?.getAttribute('role')).toBe('img');
    expect(projection?.getAttribute('aria-label')).toBe('Posição projetada estimada do ônibus');
    expect(projection?.querySelector('small')).toBeNull();
    const marker = root.querySelector<HTMLElement>('.vehicle-projection');
    const fill = root.querySelector<HTMLElement>('.segment-fill');
    expect(marker?.style.top.endsWith('%')).toBe(true);
    expect(parseFloat(marker?.style.top ?? '')).toBeCloseTo(30);
    expect(parseFloat(fill?.style.height ?? '')).toBeCloseTo(30);
    expect(root.textContent).toContain('350 m');
    expect(root.textContent).toContain('650 m');
    const before = root.querySelector<HTMLElement>('.vehicle-projection')?.style.top;
    fixture.componentRef.setInput('vehicleProgress', {
      ...value,
      match_status: 'provisional',
      observed_at: '2026-11-18T12:00:10Z',
      progress_fraction: 0.5,
    });
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:10Z'));
    fixture.detectChanges();
    expect(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top).not.toBe(before);
    expect(
      parseFloat(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(80);
    expect(
      parseFloat(root.querySelector<HTMLElement>('.segment-fill')?.style.height ?? ''),
    ).toBeCloseTo(80);
    expect(main?.open).toBe(true);
    expect(stop?.open).toBe(true);
    fixture.componentRef.setInput('vehicleProgress', { ...value, match_status: 'ambiguous' });
    fixture.detectChanges();
    expect(root.querySelector('.vehicle-projection')).toBeNull();
    fixture.destroy();
  });
  it('marks only earlier GTFS occurrences in the projection and preserves the next stop and native controls', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const value = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    if (!value.previous_stop || !value.next_stop) throw new Error('Missing projection fixture');
    const row = { ...value, match_status: 'provisional' };
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.componentRef.setInput('vehicleProgress', row);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const items = Array.from(root.querySelectorAll('li'));
    const colors = () => items.map((item) => item.classList.contains('is-projected-before'));
    expect(colors()).toEqual([true, false, false]);
    expect(root.querySelector('.journey-timeline.has-projection')).not.toBeNull();
    expect(items[1].classList.contains('is-next')).toBe(true);
    expect(items[2].classList.contains('is-next')).toBe(false);
    expect(root.querySelector('ol')?.getAttribute('aria-label')).toContain(
      'sem confirmação de passagem',
    );
    expect(root.querySelector('.vehicle-segment')?.getAttribute('aria-label')).toBe(
      'Posição projetada estimada do ônibus',
    );
    expect(fixture.componentInstance.vehicleView.confirmed).toBe(false);
    expect(root.querySelectorAll('.is-completed, [aria-current="step"]')).toHaveLength(0);
    const main = root.querySelector<HTMLDetailsElement>('.journey-dropdown');
    const middle = items[1].querySelector<HTMLDetailsElement>('.stop-dropdown');
    middle?.querySelector('summary')?.click();
    main?.querySelector('summary')?.click();
    fixture.componentRef.setInput('vehicleProgress', {
      ...row,
      observed_at: '2026-11-18T12:00:10Z',
      progress_fraction: 0.75,
      previous_stop: value.next_stop,
      next_stop: { ...value.previous_stop, pattern_sequence: 35, progress_fraction: 0.9 },
      upcoming_stops: [
        {
          stop_id: 'A',
          stop_sequence: 35,
          stop_name: 'Origin',
          distance_remaining_m: 150,
          progress_fraction: 0.9,
        },
      ],
    });
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:10Z'));
    fixture.detectChanges();
    expect(Array.from(root.querySelectorAll('li'))).toEqual(items);
    expect(colors()).toEqual([true, true, false]);
    // The repeated Origin has the same stop ID but is a later GTFS occurrence.
    expect(pattern.stops[0].id).toBe(pattern.stops[2].id);
    expect(items[2].classList.contains('is-next')).toBe(true);
    expect(items[1].classList.contains('has-vehicle-segment')).toBe(true);
    expect(root.querySelector('.stop-distance')?.textContent).toBe('150 m');
    expect(
      parseFloat(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(50);
    expect(
      parseFloat(root.querySelector<HTMLElement>('.segment-fill')?.style.height ?? ''),
    ).toBeCloseTo(50);
    expect(main?.open).toBe(false);
    expect(middle?.open).toBe(true);
    expect(pattern.stops).toHaveLength(3);
    const latest = fixture.componentInstance.vehicleProgress;
    if (!latest) throw new Error('Missing selected vehicle projection');
    fixture.componentRef.setInput('vehicleProgress', { ...latest, match_status: 'matched' });
    fixture.detectChanges();
    expect(fixture.componentInstance.vehicleView.confirmed).toBe(true);
    expect(fixture.componentInstance.vehicleProgress?.passage_status).toBe('not_observed');
    expect(
      Array.from(root.querySelectorAll('li'), (item) =>
        item.classList.contains('is-projected-before'),
      ),
    ).toEqual([true, false]);
    expect(root.querySelector('.is-next')?.classList.contains('is-projected-before')).toBe(false);
    expect(root.querySelectorAll('.is-completed, [aria-current="step"]')).toHaveLength(0);
    expect(middle?.open).toBe(true);
    fixture.destroy();
  });

  it.each([
    [0.1, 0, false],
    [0.35, 50, true],
    [0.6, 100, true],
  ] as const)(
    'keeps projected-before styling bounded to the bus position at fraction %s',
    async (progress, percent, previousIsBefore) => {
      await TestBed.configureTestingModule({
        imports: [JourneyStopsComponent],
      }).compileComponents();
      const fixture = TestBed.createComponent(JourneyStopsComponent);
      const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture())
        .data.patterns[0];
      const row = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
      fixture.componentRef.setInput('pattern', pattern);
      fixture.componentRef.setInput('vehicleMode', true);
      fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
      fixture.componentRef.setInput('vehicleProgress', {
        ...row,
        match_status: 'provisional',
        progress_fraction: progress,
      });
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      expect(
        Array.from(root.querySelectorAll('li'), (item) =>
          item.classList.contains('is-projected-before'),
        ),
      ).toEqual([previousIsBefore, false, false]);
      expect(root.querySelector('.is-next')?.classList.contains('is-projected-before')).toBe(false);
      expect(
        parseFloat(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
      ).toBeCloseTo(percent);
      expect(
        parseFloat(root.querySelector<HTMLElement>('.segment-fill')?.style.height ?? ''),
      ).toBeCloseTo(percent);
      fixture.destroy();
    },
  );

  it('removes projected-before styling when projection is invalid, outdated or belongs to another pattern', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const row = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    const root: HTMLElement = fixture.nativeElement;
    for (const invalid of [
      { ...row, match_status: 'ambiguous' },
      { ...row, match_status: 'unavailable' },
      { ...row, match_status: 'stale' },
      { ...row, pattern_id: pattern.pattern_id + 1 },
      { ...row, feed_version_id: pattern.feed_version_id + 1 },
      { ...row, observed_at: '2026-11-18T11:50:00Z' },
      { ...row, previous_stop: null },
      { ...row, progress_fraction: null },
    ]) {
      fixture.componentRef.setInput('vehicleProgress', { ...row, match_status: 'provisional' });
      fixture.detectChanges();
      expect(root.querySelectorAll('.is-projected-before')).toHaveLength(1);
      fixture.componentRef.setInput('vehicleProgress', invalid);
      fixture.detectChanges();
      expect(root.querySelector('.is-projected-before')).toBeNull();
      expect(root.querySelector('.has-projection')).toBeNull();
      expect(root.querySelector('.vehicle-projection')).toBeNull();
    }
    fixture.componentRef.setInput('vehicleProgress', row);
    fixture.componentRef.setInput('vehicleMode', false);
    fixture.detectChanges();
    expect(root.querySelector('.is-projected-before')).toBeNull();
    expect(root.querySelector('.vehicle-projection')).toBeNull();
    fixture.destroy();
  });

  it('keeps the reference green and future blue with an opaque bus above both segment layers in all themes', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const row = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.componentRef.setInput('vehicleProgress', { ...row, match_status: 'provisional' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const theme = TestBed.inject(ThemeService);
    const previous = theme.theme();
    try {
      for (const mode of ['light', 'dark', 'system'] as const) {
        theme.set(mode);
        fixture.detectChanges();
        TestBed.tick();
        const rules = Array.from(document.styleSheets)
          .flatMap((sheet) => Array.from(sheet.cssRules))
          .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);
        const localGreen = rules.find(
          (rule) =>
            root.matches(rule.selectorText) && rule.style.getPropertyValue('--projected-before'),
        );
        expect(localGreen?.style.getPropertyValue('--projected-before').trim().toLowerCase()).toBe(
          '#4b8501',
        );
        const future = rules.find(
          (rule) =>
            rule.selectorText.includes('.has-projection') && rule.selectorText.includes('::before'),
        );
        expect(future?.style.getPropertyValue('background')).toBe('var(--primary)');
        const base = rules.find(
          (rule) =>
            rule.selectorText.includes('.vehicle-segment') &&
            rule.selectorText.includes('::before'),
        );
        const fill = rules.find(
          (rule) =>
            rule.selectorText.includes('.segment-fill') &&
            rule.style.getPropertyValue('background'),
        );
        const marker = rules.find(
          (rule) =>
            rule.selectorText.includes('.vehicle-projection') &&
            rule.style.getPropertyValue('background'),
        );
        expect(base?.style.getPropertyValue('background')).toBe('var(--primary)');
        expect(fill?.style.getPropertyValue('background')).toBe('var(--projected-before)');
        expect(marker?.style.getPropertyValue('background')).toBe('var(--primary)');
        expect(marker?.style.getPropertyValue('box-shadow')).toContain('var(--bg-card)');
        expect(Number(base?.style.getPropertyValue('z-index'))).toBeLessThan(
          Number(fill?.style.getPropertyValue('z-index')),
        );
        expect(Number(fill?.style.getPropertyValue('z-index'))).toBeLessThan(
          Number(marker?.style.getPropertyValue('z-index')),
        );
        expect(marker?.style.getPropertyValue('transform')).toBe('translateY(-50%)');
        const stopLayout = rules.find(
          (rule) =>
            rule.selectorText.includes('.stop-dropdown') &&
            rule.style.getPropertyValue('min-height'),
        );
        const projectedRow = root.querySelector<HTMLLIElement>(
          '.journey-timeline > li.has-vehicle-segment',
        );
        if (!projectedRow) throw new Error('Expected the stop occurrence with the projected bus');
        const rowLayout = rules.find(
          (rule) =>
            rule.selectorText.includes('.journey-timeline') &&
            projectedRow.matches(rule.selectorText) &&
            rule.style.getPropertyValue('padding-left'),
        );
        const segmentLayout = rules.find(
          (rule) =>
            rule.selectorText.includes('.has-vehicle-segment') &&
            rule.style.getPropertyValue('padding-bottom'),
        );
        const stopCenter = parseFloat(localGreen?.style.getPropertyValue('--stop-center') ?? '');
        const railAxis = parseFloat(localGreen?.style.getPropertyValue('--rail-axis') ?? '');
        const markerWidth = parseFloat(marker?.style.getPropertyValue('width') ?? '');
        const markerLeft = parseFloat(marker?.style.getPropertyValue('left') ?? '');
        expect(parseFloat(stopLayout?.style.getPropertyValue('min-height') ?? '')).toBe(
          stopCenter * 2,
        );
        expect(
          parseFloat(stopLayout?.style.getPropertyValue('min-height') ?? ''),
        ).toBeGreaterThanOrEqual(44);
        expect(markerWidth).toBe(20);
        expect(parseFloat(marker?.style.getPropertyValue('height') ?? '')).toBe(markerWidth);
        expect(markerLeft + markerWidth / 2).toBe(railAxis);
        // The compact 3 px halo must fit before the text/card begins.
        expect(parseFloat(rowLayout?.style.getPropertyValue('padding-left') ?? '')).toBeGreaterThan(
          railAxis + markerWidth / 2 + 3,
        );
        expect(
          parseFloat(segmentLayout?.style.getPropertyValue('padding-bottom') ?? ''),
        ).toBeGreaterThan(markerWidth);

        expect(
          parseFloat(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
        ).toBeCloseTo(30);
        expect(
          parseFloat(root.querySelector<HTMLElement>('.segment-fill')?.style.height ?? ''),
        ).toBeCloseTo(30);
        expect(root.querySelector('.is-next')?.classList.contains('is-projected-before')).toBe(
          false,
        );
        expect(root.querySelectorAll('.stop-distance')).toHaveLength(2);
        for (const distance of root.querySelectorAll('.stop-distance')) {
          expect(distance.nextElementSibling?.classList.contains('chevron')).toBe(true);
        }
        expect(root.textContent).toContain('350 m');
        expect(root.textContent).toContain('650 m');
      }
    } finally {
      theme.set(previous);
      fixture.destroy();
    }
  });

  it('formats display names and inline metres without changing GTFS identity or provisional confidence', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const original = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture())
      .data.patterns[0];
    const pattern = {
      ...original,
      stops: original.stops.map((stop) => ({ ...stop, name: stop.name + ' B/C' })),
    };
    const row = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.componentRef.setInput('vehicleProgress', {
      ...row,
      match_status: 'provisional',
      upcoming_stops: row.upcoming_stops?.map((stop) => ({
        ...stop,
        distance_remaining_m: 1146.8,
      })),
    });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('h3')?.textContent).toBe('Origin');
    expect(root.querySelector('h3')?.getAttribute('title')).toBe('Origin B/C');
    expect(pattern.stops[0].name).toBe('Origin B/C');
    expect(pattern.stops[0].id).toBe(original.stops[0].id);
    expect(fixture.componentInstance.vehicleView.confirmed).toBe(false);
    const distance = root.querySelector('.stop-distance');
    expect(distance?.textContent).toBe('1.147 m');
    expect(distance?.nextElementSibling?.classList.contains('chevron')).toBe(true);
    expect(distance?.parentElement?.tagName).toBe('SUMMARY');
    expect(root.querySelectorAll('li')).toHaveLength(3);
    expect(root.querySelector('.vehicle-projection')).not.toBeNull();
    fixture.componentRef.setInput('vehicleProgress', { ...row, upcoming_stops: [] });
    fixture.detectChanges();
    expect(root.querySelector('.stop-distance')).toBeNull();
    fixture.destroy();
  });
  it.each([0, 1, 5])(
    'keeps native stop controls and a real count for %s occurrences',
    async (count) => {
      await TestBed.configureTestingModule({
        imports: [JourneyStopsComponent],
      }).compileComponents();
      const fixture = TestBed.createComponent(JourneyStopsComponent);
      const original = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture())
        .data.patterns[0];
      const pattern = {
        ...original,
        stops: Array.from({ length: count }, (_, index) => ({
          ...original.stops[index % original.stops.length],
          pattern_sequence: index * 10,
        })),
      };
      fixture.componentRef.setInput('pattern', pattern);
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      expect(root.querySelector('.journey-count')?.textContent?.trim()).toBe(
        `${count} ${count === 1 ? 'parada' : 'paradas'}`,
      );
      expect(root.querySelectorAll('.stop-dropdown > summary')).toHaveLength(count);
      expect(root.querySelectorAll('.stop-dropdown')).toHaveLength(count);
      expect(root.querySelector('.journey-timeline')?.getAttribute('tabindex')).toBe('0');
      expect(root.querySelector('.vehicle-projection')).toBeNull();
      if (count === 0)
        expect(root.querySelector('[role="status"]')?.textContent).toBe(
          'Paradas indisponíveis neste percurso.',
        );
      expect(pattern.stops).toHaveLength(count);
      fixture.destroy();
    },
  );

  it('updates the next occurrence and projected marker for another bus without resetting expansion', async () => {
    await TestBed.configureTestingModule({ imports: [JourneyStopsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(JourneyStopsComponent);
    const pattern = OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data
      .patterns[0];
    const row = StopProgressResponseSchema.parse(projectedStopProgressFixture()).data.vehicles[0];
    if (!row.next_stop) throw new Error('Missing fixture stop');
    fixture.componentRef.setInput('pattern', pattern);
    fixture.componentRef.setInput('vehicleMode', true);
    fixture.componentRef.setInput('vehicleProgress', { ...row, match_status: 'provisional' });
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:00Z'));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const main = root.querySelector<HTMLDetailsElement>('.journey-dropdown');
    const middle = root.querySelectorAll<HTMLDetailsElement>('.stop-dropdown')[1];
    middle.querySelector('summary')?.click();
    main?.querySelector('summary')?.click();
    const changed = {
      ...row,
      vehicle_prefix: 'another-unit-bus',
      match_status: 'provisional',
      observed_at: '2026-11-18T12:00:10Z',
      progress_fraction: 0.75,
      previous_stop: row.next_stop,
      next_stop: {
        ...row.next_stop,
        id: 10,
        gtfs_stop_id: 'A',
        pattern_sequence: 35,
        progress_fraction: 0.9,
      },
      upcoming_stops: [
        {
          stop_id: 'A',
          stop_sequence: 35,
          stop_name: 'Origin',
          distance_remaining_m: 150,
          progress_fraction: 0.9,
        },
      ],
    };
    fixture.componentRef.setInput('vehicleProgress', changed);
    fixture.componentRef.setInput('observationTime', Date.parse('2026-11-18T12:00:10Z'));
    fixture.detectChanges();
    const stops = root.querySelectorAll('li');
    expect(stops[2].classList.contains('is-next')).toBe(true);
    expect(stops[0].classList.contains('is-next')).toBe(false);
    expect(stops[1].querySelector('.vehicle-projection')).not.toBeNull();
    expect(stops[0].querySelector('.vehicle-projection')).toBeNull();
    expect(
      parseFloat(root.querySelector<HTMLElement>('.vehicle-projection')?.style.top ?? ''),
    ).toBeCloseTo(50);
    expect(root.querySelector('.stop-distance')?.textContent).toBe('150 m');
    expect(main?.open).toBe(false);
    expect(middle.open).toBe(true);
    expect(root.querySelectorAll('.stop-dropdown')[1]).toBe(middle);
    expect(root.querySelectorAll('.is-completed, [aria-current="step"]')).toHaveLength(0);
    expect(root.textContent).not.toContain('another-unit-bus');
    expect(pattern.stops).toHaveLength(3);
    fixture.componentRef.setInput('pattern', { ...pattern, pattern_id: pattern.pattern_id + 1 });
    fixture.detectChanges();
    expect(root.querySelector('.is-next')).toBeNull();
    expect(root.querySelector('.vehicle-projection')).toBeNull();
    expect(root.querySelector<HTMLDetailsElement>('.journey-dropdown')?.open).toBe(true);
    fixture.destroy();
  });
});
