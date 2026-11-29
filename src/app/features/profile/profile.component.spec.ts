import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProfileComponent } from './profile.component';
import { AuthService } from '../../core/services/auth.service';
import { FavoritesService } from '../../core/services/favorites.service';
import { ThemeService } from '../../core/services/theme.service';
import { TEST_LINES } from '../../../testing/fixtures/transit.fixture';

function setup(
  unavailable = false,
  user: { name: string; email: string } | null = {
    name: 'Hudson Tavares',
    email: 'hudson@example.com',
  },
) {
  const auth = {
    getUser: () => user,
    logout: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: auth },
      {
        provide: FavoritesService,
        useValue: {
          getFavorites: () =>
            unavailable ? throwError(() => new Error('offline')) : of(TEST_LINES),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ProfileComponent);
  fixture.detectChanges();
  return { fixture, auth };
}

describe('Profile page', () => {
  it('renders the account and actual favorite count without invented activity statistics', () => {
    const { fixture } = setup();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Hudson Tavares');
    expect(fixture.nativeElement.querySelector('.profile-avatar').textContent).toBe('HT');
    expect(fixture.nativeElement.querySelector('.profile-account p').textContent).toBe(
      'hudson@example.com',
    );
    expect(fixture.nativeElement.querySelector('.profile-badges')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-header').textContent).not.toContain(
      'Free',
    );
    expect(fixture.nativeElement.querySelector('.profile-header').textContent).not.toContain(
      'Navegador',
    );
    expect(
      [...fixture.nativeElement.querySelectorAll('dd')].map((item: any) => item.textContent.trim()),
    ).toEqual(['3', '—', '—']);
    expect(fixture.nativeElement.textContent).not.toContain('Instalado');
  });
  it('keeps one segmented theme control and token-based light surfaces without changing account data', () => {
    const { fixture } = setup();
    const host: HTMLElement = fixture.nativeElement;
    const theme = TestBed.inject(ThemeService);
    const previous = theme.theme();
    const header = host.querySelector<HTMLElement>('.profile-header');
    if (!header) throw new Error('Missing profile header');
    expect(host.querySelector('app-theme-switcher')).toBeNull();
    expect(header.querySelector('button')).toBeNull();
    expect(host.querySelectorAll('[role="group"][aria-label="Preferência de tema"]')).toHaveLength(
      1,
    );
    const buttons = host.querySelectorAll<HTMLButtonElement>('.profile-theme-options button');
    expect(Array.from(buttons, (button) => button.textContent?.trim())).toEqual([
      'Claro',
      'Escuro',
      'Sistema',
    ]);
    const stylesFor = (element: Element) =>
      Array.from(document.styleSheets)
        .flatMap((sheet) => Array.from(sheet.cssRules))
        .filter(
          (rule): rule is CSSStyleRule =>
            rule instanceof CSSStyleRule && element.matches(rule.selectorText),
        );
    try {
      buttons[0].click();
      fixture.detectChanges();
      expect(theme.theme()).toBe('light');
      expect(host.querySelector('.profile-light')).not.toBeNull();
      expect(
        stylesFor(header).some(
          (rule) =>
            rule.style.getPropertyValue('background') === 'var(--bg-card)' &&
            rule.style.getPropertyValue('color') === 'var(--text-main)',
        ),
      ).toBe(true);
      const email = host.querySelector('.profile-account p');
      const avatar = host.querySelector('.profile-avatar');
      if (!email || !avatar) throw new Error('Missing account identification');
      expect(
        stylesFor(email).some(
          (rule) =>
            rule.style.getPropertyValue('color') === 'var(--text-muted)' &&
            rule.style.getPropertyValue('opacity') === '1',
        ),
      ).toBe(true);
      expect(
        stylesFor(avatar).some(
          (rule) =>
            rule.style.getPropertyValue('background') === 'var(--bg-input)' &&
            rule.style.getPropertyValue('color') === 'var(--text-main)',
        ),
      ).toBe(true);
      for (const card of host.querySelectorAll('.profile-stats > div')) {
        expect(
          stylesFor(card).some(
            (rule) =>
              rule.style.getPropertyValue('background') === 'var(--bg-input)' &&
              rule.style.getPropertyValue('border-color') === 'var(--border)',
          ),
        ).toBe(true);
      }
      for (const [index, mode] of [
        [1, 'dark'],
        [2, 'system'],
      ] as const) {
        buttons[index].click();
        fixture.detectChanges();
        expect(theme.theme()).toBe(mode);
        expect(localStorage.getItem('mobility-theme')).toBe(mode);
        expect(host.querySelector('.profile-light') !== null).toBe(!theme.isDark());
        expect(host.querySelectorAll('.profile-theme-options [aria-pressed="true"]')).toHaveLength(
          1,
        );
        expect(buttons[index].getAttribute('aria-pressed')).toBe('true');
      }
      expect(host.querySelector('.profile-header')).toBe(header);
      expect(host.querySelector('h1')?.textContent).toBe('Hudson Tavares');
      expect(email.textContent).toBe('hudson@example.com');
      expect(avatar.textContent).toBe('HT');
      expect(Array.from(host.querySelectorAll('dd'), (item) => item.textContent?.trim())).toEqual([
        '3',
        '—',
        '—',
      ]);
    } finally {
      theme.set(previous);
    }
  });

  it.each([false, true])(
    'uses the resolved system appearance with dark=%s and keeps only three theme choices',
    (dark) => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: dark, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
      );
      const { fixture } = setup();
      const theme = TestBed.inject(ThemeService);
      const previous = theme.theme();
      try {
        theme.set('system');
        fixture.detectChanges();
        const host: HTMLElement = fixture.nativeElement;
        expect(theme.isDark()).toBe(dark);
        expect(host.querySelector('.profile-light') !== null).toBe(!dark);
        expect(host.querySelector('app-theme-switcher')).toBeNull();
        expect(host.querySelectorAll('.profile-theme-options button')).toHaveLength(3);
        expect(
          host
            .querySelector('[aria-label="Selecionar tema Sistema"]')
            ?.getAttribute('aria-pressed'),
        ).toBe('true');
        expect(localStorage.getItem('mobility-theme')).toBe('system');
      } finally {
        theme.set(previous);
        fixture.destroy();
        vi.unstubAllGlobals();
      }
    },
  );
  it('groups appearance before account actions and keeps the system preference functional', () => {
    const { fixture } = setup();
    const host: HTMLElement = fixture.nativeElement;
    const body = host.querySelector('.profile-body');
    expect(body?.firstElementChild?.classList.contains('profile-theme')).toBe(true);
    expect(host.querySelector('#profile-appearance-title')?.textContent).toBe(
      'Aparência do aplicativo',
    );
    const settings = host.querySelector('.profile-settings');
    expect(settings?.children).toHaveLength(4);
    const labels = settings?.querySelectorAll('button .profile-menu-label strong') ?? [];
    expect(Array.from(labels, (item) => item.textContent?.trim())).toEqual([
      'Preferências FUTURO',
      'Privacidade e dados',
      'Sobre o Mobility',
      'Central de ajuda FUTURO',
    ]);
    expect(host.textContent).not.toContain('Manutenção');
    expect(host.querySelector('a[href="/profile/maintenance"]')).toBeNull();
    expect(host.querySelector('.profile-logout')?.textContent).toContain('Sair da conta');
    const future = host.querySelector<HTMLDetailsElement>('.profile-future');
    expect(future?.open).toBe(false);
    future?.querySelector('summary')?.click();
    expect(future?.open).toBe(true);
    const theme = TestBed.inject(ThemeService);
    const previous = theme.theme();
    try {
      host.querySelector<HTMLButtonElement>('[aria-label="Selecionar tema Sistema"]')?.click();
      fixture.detectChanges();
      expect(theme.theme()).toBe('system');
      expect(localStorage.getItem('mobility-theme')).toBe('system');
      expect(
        host.querySelector('.profile-theme-options [aria-pressed="true"]')?.textContent,
      ).toContain('Sistema');
    } finally {
      theme.set(previous);
    }
  });

  it('keeps information dialogs and preference navigation functional in the compact grouping', () => {
    const { fixture } = setup();
    const host: HTMLElement = fixture.nativeElement;
    const dialog = host.querySelector<HTMLDialogElement>('.profile-dialog');
    const section = host.querySelector<HTMLElement>('.profile-theme');
    if (!dialog || !section) throw new Error('Missing profile controls');
    dialog.showModal = vi.fn();
    section.scrollIntoView = vi.fn();
    const actions = host.querySelectorAll<HTMLButtonElement>('button.profile-menu-item');
    actions[0].click();
    expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    for (const [index, state] of [
      [1, 'privacy'],
      [2, 'about'],
      [3, 'help'],
    ] as const) {
      actions[index].click();
      fixture.detectChanges();
      expect(fixture.componentInstance.information()).toBe(state);
      expect(host.querySelector('#profile-dialog-title')?.textContent?.trim()).toBe(
        state === 'privacy'
          ? 'Privacidade e dados'
          : state === 'about'
            ? 'Sobre o Mobility'
            : 'Central de ajuda',
      );
    }
    expect(dialog.showModal).toHaveBeenCalledTimes(3);
  });

  it('keeps the install action available outside the account menu when supported', () => {
    const { fixture } = setup();
    const host: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.pwa.standalone.set(false);
    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
    window.dispatchEvent(event);
    fixture.detectChanges();

    const install = host.querySelector<HTMLButtonElement>('.profile-body > .profile-install');
    expect(install?.textContent).toContain('Instalar Mobility');
    install?.click();
    expect(prompt).toHaveBeenCalledOnce();
  });

  it('renders neutral account information when session details are absent', () => {
    const { fixture } = setup(true, null);
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('h1')?.textContent).toBe('Seu perfil');
    expect(host.querySelector('.profile-account p')?.textContent).toBe('E-mail não informado');
    expect(host.querySelector('.profile-avatar')?.textContent).toBe('M');
    expect(host.querySelector('dd')?.textContent).toBe('—');
    expect(host.textContent).not.toMatch(/\d+ viagens|quilômetros|economia de tempo/);
  });

  it('does not report zero favorites when the API is unavailable and logs out using the existing auth integration', () => {
    const { fixture, auth } = setup(true);
    expect(fixture.nativeElement.querySelector('dd').textContent).toBe('—');
    fixture.nativeElement.querySelector('.profile-logout').click();
    expect(auth.logout).toHaveBeenCalledOnce();
  });
  it('não apresenta estatísticas demonstrativas e usa o logout oficial', () => {
    const { fixture, auth } = setup();
    expect(fixture.nativeElement.querySelector('.profile-demo')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Hudson Tavares');
    expect(fixture.nativeElement.querySelector('.profile-account p').textContent).toBe(
      'hudson@example.com',
    );
    expect(fixture.nativeElement.textContent).not.toContain('24 buscas de exemplo');
    fixture.nativeElement.querySelector('.profile-logout').click();
    expect(auth.logout).toHaveBeenCalledOnce();
  });
});
