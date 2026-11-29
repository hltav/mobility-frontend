import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { FavoritesComponent } from './favorites.component';
import { FavoritesService } from '../../core/services/favorites.service';
import { TEST_LINES } from '../../../testing/fixtures/transit.fixture';
import { ThemeService } from '../../core/services/theme.service';
import { BusLine } from '../../core/schemas/bus-line.schema';

function setup(lines: BusLine[] = [{ ...TEST_LINES[0], id: 7, database_id: 7, favorite_id: 91 }]) {
  const service = { getFavorites: vi.fn(() => of(lines)), removeFavorite: vi.fn(() => of({})) };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: FavoritesService, useValue: service }],
  });
  const fixture = TestBed.createComponent(FavoritesComponent);
  fixture.detectChanges();
  return { fixture, service, component: fixture.componentInstance };
}

describe('Favorites page', () => {
  it('uses the compact shared header without changing favorite requests or actions', () => {
    const { fixture, service } = setup();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('app-page-header h1')?.id).toBe('favorites-title');
    expect(host.querySelector('.favorites-page')?.getAttribute('aria-labelledby')).toBe(
      'favorites-title',
    );
    expect(host.querySelector('.theme-action')).toBeNull();
    expect(host.querySelector('app-theme-switcher')).toBeNull();
    expect(host.querySelector('.page-header-plain')).not.toBeNull();
    expect(host.querySelector('.page-actions .favorites-add')?.getAttribute('href')).toBe(
      '/search',
    );
    expect(host.querySelectorAll('.page-actions a')).toHaveLength(1);
    expect(host.querySelector('.feed-destination')?.textContent).toBe(TEST_LINES[0].destination);
    expect(host.querySelector('.theme-switcher')).toBeNull();
    expect(host.querySelector('.home-feed.feed-translucent .compact-details')).not.toBeNull();
    expect(host.querySelector('.feed-summary')?.textContent?.trim()).toBe('Sem previsão');
    expect(host.querySelector('.compact-favorite')?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.compact-favorite')?.getAttribute('aria-label')).toContain(
      'Remover linha',
    );
    const theme = TestBed.inject(ThemeService);
    const previous = theme.theme();
    for (const preference of ['light', 'dark', 'system'] as const) {
      theme.set(preference);
      fixture.detectChanges();
      TestBed.tick();
      expect(theme.theme()).toBe(preference);
      expect(localStorage.getItem('mobility-theme')).toBe(preference);
      expect(document.documentElement.classList.contains('dark')).toBe(theme.isDark());
    }
    expect(service.getFavorites).toHaveBeenCalledOnce();
    expect(service.removeFavorite).not.toHaveBeenCalled();
    theme.set(previous);
  });
  it('mostra estado vazio com acesso à busca sem linha fictícia', () => {
    const { fixture } = setup([]);
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Favoritos');
    expect(fixture.nativeElement.textContent).toContain('Nenhuma linha favorita ainda');
    expect(fixture.nativeElement.querySelector('.favorite-example').getAttribute('href')).toBe(
      '/search',
    );
  });

  it('opens the internal line ID and deletes the favorite ID, waiting for confirmation', () => {
    const { fixture, service, component } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-details').click();
    expect(navigate).toHaveBeenCalledWith(['/lines', 7]);
    const request = new Subject<{}>();
    service.removeFavorite.mockReturnValue(request);
    fixture.nativeElement.querySelector('.compact-favorite').click();
    fixture.detectChanges();
    expect(service.removeFavorite).toHaveBeenCalledWith(91);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(component.favorites()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.compact-favorite').disabled).toBe(true);
    request.next({});
    request.complete();
    fixture.detectChanges();
    expect(component.favorites()).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('.favorites-empty')).not.toBeNull();
  });

  it('keeps an unresolved line removable without navigating with an external identifier', () => {
    const { fixture, service } = setup([
      { ...TEST_LINES[0], id: 33624, database_id: null, favorite_id: 91 },
    ]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.nativeElement.querySelector('.compact-details').click();
    expect(navigate).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('.compact-favorite').click();
    expect(service.removeFavorite).toHaveBeenCalledExactlyOnceWith(91);
  });

  it('preserves the add action during loading and does not substitute a false empty list', () => {
    const { fixture, service, component } = setup();
    const response = new Subject<BusLine[]>();
    service.getFavorites.mockReturnValue(response);
    component.loadFavorites();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.favorites-body').getAttribute('aria-busy')).toBe(
      'true',
    );
    expect(fixture.nativeElement.querySelector('.favorites-empty')).toBeNull();
    expect(fixture.nativeElement.querySelector('.favorites-add').getAttribute('href')).toBe(
      '/search',
    );
    response.next([]);
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.favorites-empty')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-line-card')).toBeNull();
    expect(service.getFavorites).toHaveBeenCalledTimes(2);
  });

  it('reads a fresh source for a new page instance without retaining another favorite list', () => {
    const { fixture, service } = setup();
    expect(fixture.nativeElement.querySelector('app-line-card')).not.toBeNull();
    fixture.destroy();
    service.getFavorites.mockReturnValue(of([]));
    const next = TestBed.createComponent(FavoritesComponent);
    next.detectChanges();
    expect(next.nativeElement.querySelector('app-line-card')).toBeNull();
    expect(next.nativeElement.querySelector('.favorites-empty')).not.toBeNull();
    expect(service.getFavorites).toHaveBeenCalledTimes(2);
  });

  it('preserves the line if deletion fails and allows retry', () => {
    const { service, component } = setup();
    service.removeFavorite.mockReturnValue(throwError(() => new Error('offline')));
    component.removeFavorite(component.favorites()[0]);
    expect(component.favorites()).toHaveLength(1);
    expect(component.pending()).toBeNull();
  });

  it('renders a retry state on API failure instead of a false empty list', () => {
    const { fixture, service, component } = setup();
    service.getFavorites.mockReturnValue(throwError(() => new Error('offline')));
    component.loadFavorites();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.favorites-empty')).toBeNull();
    service.getFavorites.mockReturnValue(of([]));
    fixture.nativeElement.querySelector('[role="alert"] button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.favorites-empty')).not.toBeNull();
  });

  it('usa a busca oficial no estado vazio mesmo com providers de teste', () => {
    const { fixture } = setup([]);
    expect(fixture.nativeElement.textContent).not.toContain('CALLAO');
    expect(fixture.nativeElement.textContent).not.toContain('146');
    expect(fixture.nativeElement.querySelector('.favorite-example').getAttribute('href')).toBe(
      '/search',
    );
  });
});
