import { Component, computed, inject, input } from '@angular/core';
import { Theme, ThemeService } from '../../../core/services/theme.service';
import { IconComponent, IconName } from '../icon/icon.component';

@Component({
  selector: 'app-theme-switcher',
  standalone: true,
  imports: [IconComponent],
  styleUrl: './theme-switcher.component.css',
  template: `@if (compact()) {
      <div class="compact-theme" role="group" aria-label="Tema da interface">
        <button
          type="button"
          class="theme-action"
          [attr.aria-label]="actionLabel()"
          [title]="actionLabel()"
          (click)="theme.set(theme.isDark() ? 'light' : 'dark')"
        >
          <app-icon
            [name]="theme.isDark() ? 'sun' : 'moon'"
            [style.color]="theme.isDark() ? '#eab308' : null"
          />
        </button>
        <details class="theme-preferences" #preferences>
          <summary
            #preferenceToggle
            aria-label="Escolher tema claro, escuro ou sistema"
            title="Preferência de tema"
            (keydown.escape)="preferences.open = false; preferenceToggle.focus()"
          >
            <span aria-hidden="true">⋮</span>
          </summary>
          <div class="theme-choices" role="group" aria-label="Preferência de tema">
            @for (option of options; track option.value) {
              <button
                type="button"
                [attr.aria-pressed]="theme.theme() === option.value"
                (keydown.escape)="preferences.open = false; preferenceToggle.focus()"
                (click)="
                  theme.set(option.value); preferences.open = false; preferenceToggle.focus()
                "
              >
                {{ option.label }}
              </button>
            }
          </div>
        </details>
      </div>
    } @else {
      <div class="theme-switcher" role="group" aria-label="Tema da interface">
        @for (option of options; track option.value) {
          <button
            type="button"
            class="icon-button"
            [class.is-selected]="theme.theme() === option.value"
            [attr.aria-label]="option.label"
            [attr.aria-pressed]="theme.theme() === option.value"
            [title]="option.label"
            (click)="theme.set(option.value)"
          >
            <app-icon [name]="option.icon" />
          </button>
        }
      </div>
    }`,
})
export class ThemeSwitcherComponent {
  readonly compact = input(false);
  readonly theme = inject(ThemeService);
  readonly actionLabel = computed(
    () =>
      `Tema atual: ${this.theme.theme() === 'system' ? 'sistema, ' : ''}${this.theme.isDark() ? 'escuro' : 'claro'}. Ativar tema ${this.theme.isDark() ? 'claro' : 'escuro'}.`,
  );
  readonly options: { value: Theme; label: string; icon: IconName }[] = [
    { value: 'light', label: 'Tema claro', icon: 'sun' },
    { value: 'dark', label: 'Tema escuro', icon: 'moon' },
    { value: 'system', label: 'Usar tema do sistema', icon: 'monitor' },
  ];
}
