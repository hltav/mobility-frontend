import { firstValueFrom, of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { JourneyPatternsService } from '../../core/services/journey-patterns.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { TEST_PROVIDERS } from '../../../testing/providers/transit.providers';
import { TEST_LINES } from '../../../testing/fixtures/transit.fixture';
import { SearchComponent } from '../search/search.component';
import { HomeComponent } from '../home/home.component';
import { LineDetailsComponent } from '../line-details/line-details.component';
import { FavoritesService } from '../../core/services/favorites.service';

function configureRoute(id = '146') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      ...TEST_PROVIDERS,
      {
        provide: JourneyPatternsService,
        useValue: { getOperational: () => of({ data: { status: 'unavailable', patterns: [] } }) },
      },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: convertToParamMap({}),
            paramMap: convertToParamMap({ id }),
          },
        },
      },
    ],
  });
}

describe('Fluxos oficiais com providers exclusivos de teste', () => {
  it('renderiza fixtures sem HTTP e adiciona/remove favoritos sem navegar pelo coração', async () => {
    configureRoute();
    const fixture = TestBed.createComponent(SearchComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.allLines().map((line) => line.code)).toEqual([
      '146',
      '15',
      '152',
    ]);
    expect(fixture.componentInstance.allLines().map((line) => line.buses.length)).toEqual([
      4, 7, 3,
    ]);
    expect(fixture.nativeElement.querySelector('.preview-notice')).toBeNull();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const favorites = TestBed.inject(FavoritesService);
    const add = vi.spyOn(favorites, 'addFavorite');
    const remove = vi.spyOn(favorites, 'removeFavorite');
    const http = TestBed.inject(HttpTestingController);
    const host: HTMLElement = fixture.nativeElement;
    const heart = host.querySelector<HTMLButtonElement>('.compact-favorite');
    if (!heart) throw new Error('Missing favorite action');
    heart.click();
    fixture.detectChanges();
    expect(heart.getAttribute('aria-pressed')).toBe('true');
    expect(add).toHaveBeenCalledOnce();
    const saved = await firstValueFrom(favorites.getFavorites());
    expect(saved).toHaveLength(1);
    expect(saved[0].database_id).toBe(146);
    expect(saved[0].favorite_id).toBe(146);
    expect(fixture.componentInstance.filteredLines()[0]?.isFavorite).toBe(true);
    expect(host.querySelector('.compact-favorite')).toBe(heart);
    expect(navigate).not.toHaveBeenCalled();
    heart.click();
    fixture.detectChanges();
    expect(remove).toHaveBeenCalledExactlyOnceWith(saved[0].favorite_id);
    expect(await firstValueFrom(favorites.getFavorites())).toEqual([]);
    expect(heart.getAttribute('aria-pressed')).toBe('false');
    expect(fixture.componentInstance.filteredLines()[0]?.isFavorite).toBe(false);
    expect(host.querySelector('.compact-favorite')).toBe(heart);
    expect(navigate).not.toHaveBeenCalled();
    expect(TEST_LINES.every((line) => !line.isFavorite)).toBe(true);
    fixture.nativeElement.querySelector('.compact-details').click();
    expect(navigate).toHaveBeenCalledWith(['/lines', 146]);
    http.expectNone(() => true, 'fixtures must never use HTTP');
    http.verify();
  });

  it('renderiza fixtures isoladas na Home com navegação para as rotas oficiais', () => {
    configureRoute();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Pessoa');
    expect(fixture.nativeElement.querySelector('a.home-avatar').getAttribute('href')).toBe(
      '/profile',
    );
    expect(fixture.nativeElement.querySelector('a.shortcut[href="/favorites"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.compact-line')).toHaveLength(3);
    expect(fixture.nativeElement.querySelector('.home-footer a').getAttribute('href')).toBe(
      '/search',
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.search();
    expect(navigate).toHaveBeenCalledWith(['/search'], {
      queryParams: { from: null, to: null },
    });
    fixture.componentInstance.findStops();
    expect(navigate).toHaveBeenCalledWith(['/stops'], { queryParams: { address: null } });
    fixture.componentInstance.viewDetails(fixture.componentInstance.lines()[0]);
    expect(navigate).toHaveBeenCalledWith(['/lines', 146]);
  });

  it('renderiza detalhes com providers de teste e retorna à busca oficial', () => {
    configureRoute('15');
    TestBed.overrideComponent(LineDetailsComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(LineDetailsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.line()?.name).toBe('CANT');
    expect(component.buses()).toHaveLength(7);
    expect(component.journeys.state()).toBe('unavailable');
    expect(component.previewPattern()).toBeNull();
    component.toggleFavorite();
    expect(component.line()?.isFavorite).toBe(true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.toggleFavorite();
    expect(component.line()?.isFavorite).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/favorites']);
    component.goBack();
    expect(navigate).toHaveBeenCalledWith(['/search']);
    fixture.destroy();
  });
});
