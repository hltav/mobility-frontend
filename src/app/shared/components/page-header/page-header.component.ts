import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../icon/icon.component';

/** Presentation only: consumers retain navigation, data and action ownership. */
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [RouterLink, IconComponent],
  styleUrl: './page-header.component.css',
  template: `
    <header class="page-header" [class.page-header-plain]="plain()">
      @if (backHref(); as href) {
        <a class="page-back" [routerLink]="href" [attr.aria-label]="backLabel()"
          ><span aria-hidden="true">←</span></a
        >
      } @else if (backButton()) {
        <button
          type="button"
          class="page-back"
          [attr.aria-label]="backLabel()"
          (click)="backRequested.emit()"
        >
          <span aria-hidden="true">←</span>
        </button>
      }
      <ng-content select="[page-leading]" />
      <div class="page-heading">
        <h1 [id]="titleId()">{{ title() }}</h1>
        @if (subtitle()) {
          <p>{{ subtitle() }}</p>
        }
      </div>
      <div class="page-actions">
        <ng-content select="[page-actions]" />
        @if (notificationsUnavailable()) {
          <span
            class="page-notifications"
            role="img"
            aria-label="Notificações indisponíveis"
            title="Notificações indisponíveis"
            ><app-icon name="bell"
          /></span>
        }
      </div>
      <div class="page-header-content"><ng-content select="[page-content]" /></div>
    </header>
  `,
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly titleId = input.required<string>();
  readonly subtitle = input('');
  readonly plain = input(false);
  readonly backHref = input<string | null>(null);
  readonly backButton = input(false);
  readonly backLabel = input('Voltar');
  readonly backRequested = output<void>();
  readonly notificationsUnavailable = input(false);
}
