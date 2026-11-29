import { TestBed } from '@angular/core/testing';
import { BusLine } from '../../../core/schemas/bus-line.schema';
import { LineCardComponent } from './line-card.component';
import { LineCardPresentation } from './line-card-presentation';

const line: BusLine = {
  id: 7,
  database_id: 7,
  sptrans_id: 1007,
  code: '8000-1',
  name: 'Nome real do contrato',
  origin: 'Origem',
  destination: 'Destino',
  isFavorite: false,
  buses: [],
};

describe('LineCard identity presentation', () => {
  function renderFeed(presentation: LineCardPresentation | null = null) {
    TestBed.configureTestingModule({ imports: [LineCardComponent] });
    const fixture = TestBed.createComponent(LineCardComponent);
    fixture.componentRef.setInput('line', line);
    fixture.componentRef.setInput('homeFeed', true);
    fixture.componentRef.setInput('presentation', presentation);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the homeFeed as one strip with a neutral dot, code and working actions', () => {
    const fixture = renderFeed();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.home-feed')?.children).toHaveLength(3);
    expect(host.querySelector('.feed-status')?.getAttribute('title')).toBe(
      'Estado operacional não informado',
    );
    expect(host.querySelector('.compact-line-number')?.textContent).toBe(line.code);
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.querySelector('.home-card-icon')).toBeNull();
    expect(host.querySelector('.compact-arrival-time')).toBeNull();
    expect(host.textContent).not.toMatch(/Horário indisponível|Frequência não informada/);
    const details = vi.fn(),
      favorite = vi.fn();
    fixture.componentInstance.viewDetails.subscribe(details);
    fixture.componentInstance.toggleFavorite.subscribe(favorite);
    host.querySelector<HTMLButtonElement>('.compact-details')?.click();
    host.querySelector<HTMLButtonElement>('.compact-chevron')?.click();
    host.querySelector<HTMLButtonElement>('.compact-favorite')?.click();
    expect(details).toHaveBeenCalledTimes(2);
    expect(details).toHaveBeenLastCalledWith(line);
    expect(favorite).toHaveBeenCalledExactlyOnceWith(line);
    fixture.componentRef.setInput('favoriteActive', true);
    fixture.componentRef.setInput('favoriteDisabled', true);
    fixture.detectChanges();
    const heart = host.querySelector<HTMLButtonElement>('.compact-favorite');
    expect(heart?.getAttribute('aria-pressed')).toBe('true');
    expect(heart?.disabled).toBe(true);
  });

  it('opts Home into a real destination while retaining the default feed and its actions', () => {
    const fixture = renderFeed();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.feed-destination')).toBeNull();
    fixture.componentRef.setInput('showFeedDestination', true);
    fixture.detectChanges();
    expect(host.querySelector('.feed-with-destination')).not.toBeNull();
    expect(host.querySelector('.feed-destination')?.textContent).toBe(line.destination);
    expect(host.querySelector('.feed-destination')?.getAttribute('title')).toBe(line.name);
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.querySelector('.compact-details')?.getAttribute('aria-label')).toContain(line.name);
    const favorite = vi.fn();
    const details = vi.fn();
    fixture.componentInstance.toggleFavorite.subscribe(favorite);
    fixture.componentInstance.viewDetails.subscribe(details);
    host.querySelector<HTMLButtonElement>('.compact-favorite')?.click();
    expect(favorite).toHaveBeenCalledExactlyOnceWith(line);
    expect(details).not.toHaveBeenCalled();
    host.querySelector<HTMLButtonElement>('.compact-details')?.click();
    expect(details).toHaveBeenCalledExactlyOnceWith(line);
    fixture.componentRef.setInput('showFeedDestination', false);
    fixture.detectChanges();
    expect(host.querySelector('.feed-destination')).toBeNull();
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
  });

  it('renders only sourced inline metrics and never treats observation as arrival', () => {
    const fixture = renderFeed({
      nextArrival: { minutes: 4, sourceLabel: 'Previsão da fixture' },
      distance: {
        meters: 250,
        subject: 'stop',
        referenceLabel: 'origem da busca',
        sourceLabel: 'Cálculo da fixture',
      },
    });
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.feed-summary')?.textContent).toContain('Prev. 4 min');
    expect(host.querySelector('.feed-summary')?.textContent).toContain('Parada: 250 m');
    expect(host.querySelector('.compact-details')?.getAttribute('aria-label')).toContain(
      'origem da busca',
    );
    expect(host.querySelector('.home-line-card')).toBeNull();
    fixture.componentRef.setInput('presentation', {
      time: { kind: 'observed', iso: '2026-01-01T12:00:00Z', sourceLabel: 'Observação da fixture' },
    });
    fixture.detectChanges();
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.querySelector('time')).toBeNull();
  });

  it('opts into a translucent surface and removal label while keeping Home defaults intact', () => {
    const fixture = renderFeed();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.feed-translucent')).toBeNull();
    expect(host.querySelector('.compact-details')?.getAttribute('title')).toBeNull();
    expect(host.querySelector('.compact-details')?.hasAttribute('title')).toBe(false);
    fixture.componentRef.setInput('translucent', true);
    fixture.componentRef.setInput('removableFavorite', true);
    fixture.componentRef.setInput('favoriteActive', true);
    fixture.detectChanges();
    expect(host.querySelector('.home-feed.feed-translucent')).not.toBeNull();
    expect(host.querySelector('.compact-details')?.getAttribute('title')).toBe(
      `${line.name} · ${line.origin} → ${line.destination}`,
    );
    expect(host.querySelector('.compact-favorite')?.getAttribute('aria-label')).toBe(
      `Remover linha ${line.code} dos favoritos`,
    );
    expect(host.querySelector('.compact-details')?.getAttribute('type')).toBe('button');
    expect(host.textContent).not.toMatch(
      /Horário indisponível|Frequência não informada|\d+\s*min\b/,
    );
    fixture.componentRef.setInput('translucent', false);
    fixture.detectChanges();
    expect(host.querySelector('.feed-translucent')).toBeNull();
    expect(host.querySelector('.compact-details')?.getAttribute('title')).toBeNull();
    expect(host.querySelector('.compact-details')?.hasAttribute('title')).toBe(false);
  });

  it.each([false, true])('preserves data and action events with iconLeading=%s', (iconLeading) => {
    TestBed.configureTestingModule({ imports: [LineCardComponent] });
    const fixture = TestBed.createComponent(LineCardComponent);
    fixture.componentRef.setInput('line', line);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('iconLeading', iconLeading);
    const details = vi.fn();
    const favorite = vi.fn();
    fixture.componentInstance.viewDetails.subscribe(details);
    fixture.componentInstance.toggleFavorite.subscribe(favorite);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    if (iconLeading) {
      expect(host.querySelector('.compact-symbol svg')).not.toBeNull();
      expect(host.querySelector('.compact-line-number')?.textContent).toBe(line.code);
      expect(host.querySelector('.compact-code')?.textContent).not.toContain(line.code);
      expect(host.querySelector('.home-favorite-icon')?.getAttribute('fill')).toBe('none');
      expect(host.querySelector('.compact-chevron > svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      );
      expect(host.querySelector('.compact-chevron')?.textContent?.trim()).toBe('');
    } else {
      expect(host.querySelector('.compact-symbol')).toBeNull();
      expect(host.querySelector('.compact-code')?.textContent?.trim()).toBe(line.code);
      expect(host.querySelector('.compact-heading')).toBeNull();
    }
    expect(host.querySelector('.compact-name')?.textContent).toBe(
      iconLeading ? line.destination : line.name,
    );
    if (iconLeading) {
      expect(host.querySelector('.compact-route')).toBeNull();
    } else {
      expect(host.querySelector('.compact-route')?.textContent).toContain(line.destination);
    }
    expect(host.querySelector('.compact-buses')).toBeNull();
    expect(host.textContent).not.toMatch(/\d+\s*min\b|\d+\s*m\b|km\/h/);
    host.querySelector<HTMLButtonElement>('.compact-details')?.click();
    host.querySelector<HTMLButtonElement>('.compact-chevron')?.click();
    expect(details).toHaveBeenCalledTimes(2);
    expect(details).toHaveBeenLastCalledWith(line);
    host.querySelector<HTMLButtonElement>('.compact-favorite')?.click();
    expect(favorite).toHaveBeenCalledWith(line);
    fixture.componentRef.setInput('favoriteActive', true);
    fixture.componentRef.setInput('favoriteDisabled', true);
    fixture.detectChanges();
    const heart = host.querySelector<HTMLButtonElement>('.compact-favorite');
    expect(heart?.getAttribute('aria-pressed')).toBe('true');
    expect(heart?.getAttribute('aria-label')).toContain('Abrir favoritos');
    expect(heart?.disabled).toBe(true);
    if (iconLeading) {
      expect(heart?.querySelector('svg')?.getAttribute('fill')).toBe('currentColor');
    }
  });

  function renderHome(presentation: LineCardPresentation | null = null) {
    TestBed.configureTestingModule({ imports: [LineCardComponent] });
    const fixture = TestBed.createComponent(LineCardComponent);
    fixture.componentRef.setInput('line', line);
    fixture.componentRef.setInput('compact', true);
    fixture.componentRef.setInput('iconLeading', true);
    fixture.componentRef.setInput('presentation', presentation);
    fixture.detectChanges();
    return fixture;
  }

  it.each([null, {}])('keeps three areas and three information rows without data: %j', (data) => {
    const fixture = renderHome(data);
    const host: HTMLElement = fixture.nativeElement;
    const card = host.querySelector('.home-line-card');
    expect(card?.children).toHaveLength(3);
    expect(Array.from(card?.children ?? []).map((child) => child.className)).toEqual([
      expect.stringContaining('home-card-icon'),
      expect.stringContaining('home-card-info'),
      expect.stringContaining('home-card-indicators'),
    ]);
    expect(host.querySelector('.home-card-info')?.children).toHaveLength(3);
    expect(host.querySelector('.compact-heading')?.textContent).toContain(line.code);
    expect(host.querySelector('.compact-name')?.textContent).toBe(line.destination);
    expect(host.querySelector('.compact-arrival-time')?.textContent?.trim()).toBe(
      'Horário indisponível',
    );
    expect(host.querySelector('.compact-frequency')?.textContent?.trim()).toBe(
      'Frequência não informada',
    );
    for (const selector of ['.compact-arrival', '.compact-distance']) {
      const metric = host.querySelector(selector);
      expect(metric?.textContent?.trim()).toBe('—');
      expect(metric?.getAttribute('aria-label')).toContain('indisponível');
      expect(metric?.classList.contains('metric-unavailable')).toBe(true);
    }
    expect(host.querySelector('.home-card-indicators .compact-chevron')).not.toBeNull();
    expect(host.textContent).not.toMatch(/— min|— m|0 min|0 m/);
  });

  it('fills sourced optional fields and restores the permanent empty structure after clearing', () => {
    // Explicit test data verifies the presentation contract; it is not production telemetry.
    const fixture = renderHome({
      nextArrival: { minutes: 4, sourceLabel: 'Fonte de previsão da fixture' },
      distance: {
        meters: 250,
        subject: 'stop',
        referenceLabel: 'origem consultada',
        sourceLabel: 'Cálculo validado da fixture',
      },
      time: { kind: 'estimated', iso: '2026-01-01T12:15:00Z', sourceLabel: 'Previsão da fixture' },
      frequency: { minutes: 12, sourceLabel: 'Tabela da fixture' },
    });
    const host: HTMLElement = fixture.nativeElement;
    const column = host.querySelector('.home-card-indicators');
    expect(host.querySelector('.compact-arrival')?.textContent).toContain('Prev. 4 min');
    expect(host.querySelector('.compact-distance')?.textContent).toContain('Parada: 250 m');
    expect(host.querySelector('.compact-distance small')?.textContent).toBe('origem consultada');
    expect(host.querySelector('.compact-frequency')?.textContent).toContain('Freq. 12 min');
    expect(host.querySelector('.compact-arrival-time')?.textContent).toContain('Próxima chegada:');
    expect(host.querySelector('time')?.getAttribute('datetime')).toBe('2026-01-01T12:15:00Z');
    expect(host.querySelector('time')?.getAttribute('aria-label')).toContain('Horário previsto');
    expect(host.querySelector('time')?.textContent).toContain('Prev.');
    expect(host.querySelector('.metric-unavailable')).toBeNull();
    fixture.componentRef.setInput('presentation', null);
    fixture.detectChanges();
    expect(host.querySelector('.home-card-indicators')).toBe(column);
    expect(host.querySelector('.home-card-info')?.children).toHaveLength(3);
    expect(host.querySelector('.compact-arrival')?.textContent?.trim()).toBe('—');
    expect(host.querySelector('.compact-distance')?.textContent?.trim()).toBe('—');
    expect(host.querySelector('.compact-frequency')?.textContent).toContain(
      'Frequência não informada',
    );
    expect(host.querySelector('time')).toBeNull();
  });

  it('never treats an observed timestamp or invalid metrics as a forecast', () => {
    const fixture = renderHome({
      nextArrival: { minutes: -1, sourceLabel: 'Fonte da fixture' },
      distance: { meters: 250, subject: 'vehicle', referenceLabel: '', sourceLabel: 'Fonte' },
      time: { kind: 'observed', iso: '2026-01-01T12:00:00Z', sourceLabel: 'Telemetria da fixture' },
      frequency: { minutes: 0, sourceLabel: 'Tabela da fixture' },
    });
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.compact-arrival-time')?.textContent).toContain(
      'Horário indisponível',
    );
    expect(host.querySelector('time')).toBeNull();
    expect(host.querySelectorAll('.metric-unavailable')).toHaveLength(2);
    expect(host.textContent).not.toMatch(/250 m|0 min|Prev\./);
  });

  it('uses the destination once and falls back to the original name only when destination is absent', () => {
    const fixture = renderHome();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).not.toContain(line.name);
    expect(host.querySelector('.compact-name')?.getAttribute('title')).toBe(line.destination);
    fixture.componentRef.setInput('line', { ...line, destination: '  ' });
    fixture.detectChanges();
    expect(host.querySelector('.compact-name')?.textContent).toBe(line.name);
    expect(host.querySelectorAll('.compact-name')).toHaveLength(1);
  });

  it('keeps the previous compact presentation when the new input is omitted', () => {
    TestBed.configureTestingModule({ imports: [LineCardComponent] });
    const fixture = TestBed.createComponent(LineCardComponent);
    fixture.componentRef.setInput('line', line);
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();
    expect(fixture.componentInstance.iconLeading).toBe(false);
    expect(fixture.nativeElement.querySelector('.compact-symbol')).toBeNull();
    expect(fixture.nativeElement.querySelector('.compact-code').textContent.trim()).toBe(line.code);
  });
});
