import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ThemeService } from '../../../core/services/theme.service';
import { IconComponent } from '../icon/icon.component';
import { ThemeSwitcherComponent } from './theme-switcher.component';

describe('ThemeSwitcher compact opt-in', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    localStorage.removeItem('mobility-theme');
  });
  it('preserves all three choices in the default variant', () => {
    const fixture = TestBed.createComponent(ThemeSwitcherComponent);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.theme-switcher button')).toHaveLength(3);
    expect(host.querySelector('.theme-action')).toBeNull();
    host.querySelector<HTMLButtonElement>('[aria-label="Usar tema do sistema"]')?.click();
    expect(TestBed.inject(ThemeService).theme()).toBe('system');
  });
  it.each([false, true])(
    'shows the next action, gold sun and persisted preference for system dark=%s',
    (dark) => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: dark, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
      );
      const fixture = TestBed.createComponent(ThemeSwitcherComponent);
      fixture.componentRef.setInput('compact', true);
      const theme = TestBed.inject(ThemeService);
      theme.set('system');
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      const button = host.querySelector<HTMLButtonElement>('.theme-action');
      if (!button) throw new Error('Missing theme action');
      const icon = fixture.debugElement.query(By.css('.theme-action app-icon'));
      expect(icon.injector.get(IconComponent).name()).toBe(dark ? 'sun' : 'moon');
      expect((icon.nativeElement as HTMLElement).style.color).toBe(dark ? 'rgb(234, 179, 8)' : '');
      expect(button.getAttribute('aria-label')).toContain(
        dark ? 'Ativar tema claro' : 'Ativar tema escuro',
      );
      button.click();
      fixture.detectChanges();
      expect(theme.theme()).toBe(dark ? 'light' : 'dark');
      expect(localStorage.getItem('mobility-theme')).toBe(dark ? 'light' : 'dark');
      expect(icon.injector.get(IconComponent).name()).toBe(dark ? 'moon' : 'sun');
      const menu = host.querySelector<HTMLDetailsElement>('details');
      menu?.querySelector('summary')?.click();
      expect(menu?.open).toBe(true);
      host.querySelectorAll<HTMLButtonElement>('.theme-choices button')[2].click();
      fixture.detectChanges();
      expect(menu?.open).toBe(false);
      expect(theme.theme()).toBe('system');
      expect(localStorage.getItem('mobility-theme')).toBe('system');
      expect(host.querySelector('[aria-pressed="true"]')?.textContent?.trim()).toBe(
        'Usar tema do sistema',
      );
      menu?.querySelector('summary')?.click();
      expect(menu?.open).toBe(true);
      host
        .querySelector('.theme-choices button')
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(menu?.open).toBe(false);
      expect(theme.theme()).toBe('system');
    },
  );
});
