import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PageHeaderComponent } from './page-header.component';

@Component({
  standalone: true,
  imports: [PageHeaderComponent],
  template: `<app-page-header
    title="Título de página"
    titleId="test-page-title"
    subtitle="Informação real"
    ><button page-actions type="button" (click)="actions = actions + 1">Atualizar</button>
    <div page-content><input aria-label="Consulta" /></div
  ></app-page-header>`,
})
class HeaderHost {
  actions = 0;
}

describe('PageHeader presentation', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  it('renders semantic text and projected functional actions without adding navigation or notifications', () => {
    const fixture = TestBed.createComponent(HeaderHost);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('header h1')?.id).toBe('test-page-title');
    expect(host.querySelector('h1')?.textContent).toBe('Título de página');
    expect(host.querySelector('p')?.textContent).toBe('Informação real');
    expect(host.querySelector('.page-back')).toBeNull();
    expect(host.querySelector('.page-notifications')).toBeNull();
    expect(host.querySelector('.page-header-content input')?.getAttribute('aria-label')).toBe(
      'Consulta',
    );
    host.querySelector<HTMLButtonElement>('.page-actions button')?.click();
    expect(fixture.componentInstance.actions).toBe(1);
  });
  it('opts into an unboxed header without changing the default presentation or text', () => {
    const fixture = TestBed.createComponent(PageHeaderComponent);
    fixture.componentRef.setInput('title', 'Buscar linhas');
    fixture.componentRef.setInput('titleId', 'search-title');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const header = host.querySelector('header');
    expect(header?.classList.contains('page-header-plain')).toBe(false);
    fixture.componentRef.setInput('plain', true);
    fixture.detectChanges();
    expect(host.querySelector('header')).toBe(header);
    expect(header?.classList.contains('page-header-plain')).toBe(true);
    expect(host.querySelector('h1')?.textContent).toBe('Buscar linhas');
    expect(host.querySelector('.page-actions')?.matches(':empty')).toBe(true);
    fixture.componentRef.setInput('plain', false);
    fixture.detectChanges();
    expect(header?.classList.contains('page-header-plain')).toBe(false);
  });

  it('uses explicit back destinations or delegates back actions without guessing browser history', () => {
    const fixture = TestBed.createComponent(PageHeaderComponent);
    fixture.componentRef.setInput('title', 'Paradas');
    fixture.componentRef.setInput('titleId', 'stops-heading');
    fixture.componentRef.setInput('backHref', '/home');
    fixture.componentRef.setInput('backLabel', 'Voltar para a Home');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('a.page-back')?.getAttribute('href')).toBe('/home');
    expect(host.querySelector('a')?.getAttribute('aria-label')).toBe('Voltar para a Home');
    const back = vi.fn();
    fixture.componentInstance.backRequested.subscribe(back);
    fixture.componentRef.setInput('backHref', null);
    fixture.componentRef.setInput('backButton', true);
    fixture.componentRef.setInput('notificationsUnavailable', true);
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('button.page-back')?.click();
    expect(back).toHaveBeenCalledOnce();
    expect(host.querySelector('.page-notifications')?.getAttribute('aria-label')).toBe(
      'Notificações indisponíveis',
    );
    expect(host.querySelector('button.page-notifications')).toBeNull();
    expect(host.querySelector('p')).toBeNull();
  });
});
