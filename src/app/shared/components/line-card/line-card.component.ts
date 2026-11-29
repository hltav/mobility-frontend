import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BusLine } from '../../../core/schemas/bus-line.schema';
import { LineCardPresentation, lineCardMetrics } from './line-card-presentation';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-line-card',
  standalone: true,
  imports: [CommonModule, IconComponent],
  styleUrl: './line-card.component.css',
  template: `
    @if (homeFeed) {
      <article
        class="compact-line home-feed"
        [class.feed-translucent]="translucent"
        [class.feed-with-destination]="showFeedDestination"
      >
        <button
          type="button"
          class="compact-details feed-details"
          (click)="onViewDetails()"
          [attr.aria-label]="homeFeedLabel"
          [attr.title]="
            translucent ? line.name + ' · ' + line.origin + ' → ' + line.destination : null
          "
        >
          <span
            class="feed-status"
            aria-hidden="true"
            title="Estado operacional não informado"
          ></span>
          <strong class="compact-line-number">{{ line.code }}</strong>
          <span aria-hidden="true">·</span>
          <span class="feed-copy" [title]="homeFeedLabel">
            @if (showFeedDestination) {
              <span class="feed-destination" [title]="line.name">{{ homeDestination }}</span>
            }
            <span class="feed-summary">
              @for (metric of homeFeedMetrics; track metric.kind; let first = $first) {
                @if (!first) {
                  <span aria-hidden="true"> · </span>
                }
                @if (metric.iso) {
                  <time [attr.datetime]="metric.iso" [title]="metric.source">{{
                    metric.value
                  }}</time>
                } @else {
                  <span [title]="metric.source"
                    >{{ metric.value }}{{ metric.detail ? ' · ' + metric.detail : '' }}</span
                  >
                }
              } @empty {
                Sem previsão
              }
            </span>
          </span>
        </button>
        <button
          type="button"
          class="compact-favorite"
          (click)="onToggleFavorite()"
          [disabled]="favoriteDisabled"
          [attr.aria-pressed]="favoriteActive"
          [attr.aria-label]="
            favoriteActive
              ? removableFavorite
                ? 'Remover linha ' + line.code + ' dos favoritos'
                : 'Abrir favoritos da linha ' + line.code
              : 'Favoritar linha ' + line.code
          "
        >
          <app-icon name="heart" />
        </button>
        <button
          type="button"
          class="compact-chevron"
          (click)="onViewDetails()"
          [attr.aria-label]="'Abrir linha ' + line.code"
        >
          <app-icon name="arrow" />
        </button>
      </article>
    } @else if (compact && iconLeading) {
      @let data = homeMetrics;
      <article class="compact-line icon-leading home-line-card">
        <button
          type="button"
          class="compact-code compact-symbol home-card-icon"
          (click)="onViewDetails()"
          [attr.aria-label]="'Ver detalhes da linha ' + line.code"
        >
          <app-icon name="bus" />
        </button>
        <button
          type="button"
          class="compact-details compact-text home-card-info"
          (click)="onViewDetails()"
          [attr.aria-label]="'Ver detalhes da linha ' + line.code + ', ' + line.name"
        >
          <span class="compact-heading">
            <strong class="compact-line-number">{{ line.code }}</strong>
            <span aria-hidden="true"> · </span>
            <span class="compact-name" [title]="homeDestination">{{ homeDestination }}</span>
          </span>
          <span class="compact-arrival-time">
            @if (data.time; as time) {
              Próxima chegada:
              <time
                [attr.datetime]="time.iso"
                [title]="time.source"
                [attr.aria-label]="time.label + ': ' + time.value"
                >{{ time.value }}</time
              >
            } @else {
              <span aria-label="Próxima chegada: horário indisponível">Horário indisponível</span>
            }
          </span>
          <span class="compact-frequency" [title]="data.frequency?.source ?? ''">
            {{ data.frequency?.value ?? 'Frequência não informada' }}
          </span>
        </button>
        <div class="compact-metrics home-card-indicators">
          <span
            class="compact-arrival"
            [class.metric-unavailable]="!data.arrival"
            [attr.aria-label]="
              data.arrival
                ? data.arrival.label + ': ' + data.arrival.value
                : 'Previsão de próxima chegada indisponível'
            "
            [title]="data.arrival?.source ?? ''"
          >
            <strong>{{ data.arrival?.value ?? '—' }}</strong>
          </span>
          <span
            class="compact-distance"
            [class.metric-unavailable]="!data.distance"
            [attr.aria-label]="
              data.distance
                ? data.distance.label + ': ' + data.distance.value
                : 'Distância indisponível'
            "
            [title]="data.distance?.source ?? ''"
          >
            <strong>{{ data.distance?.value ?? '—' }}</strong>
            @if (data.distance; as distance) {
              <small>{{ distance.detail }}</small>
            }
          </span>
          <span class="home-card-actions">
            <button
              type="button"
              class="compact-favorite"
              (click)="onToggleFavorite()"
              [disabled]="favoriteDisabled"
              [attr.aria-pressed]="favoriteActive"
              [attr.aria-label]="
                favoriteActive
                  ? 'Abrir favoritos da linha ' + line.code
                  : 'Favoritar linha ' + line.code
              "
            >
              <svg
                class="home-favorite-icon"
                viewBox="0 0 24 24"
                [attr.fill]="favoriteActive ? 'currentColor' : 'none'"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
                />
              </svg>
            </button>
            <button
              type="button"
              class="compact-chevron"
              (click)="onViewDetails()"
              [attr.aria-label]="'Abrir linha ' + line.code"
            >
              <svg
                class="home-chevron-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="m9 5 7 7-7 7" />
              </svg>
            </button>
          </span>
        </div>
      </article>
    } @else if (compact) {
      <article class="compact-line">
        <button
          type="button"
          class="compact-details"
          (click)="onViewDetails()"
          [attr.aria-label]="'Ver detalhes da linha ' + line.code + ', ' + line.name"
        >
          <span class="compact-code">{{ line.code }}</span>
          <span class="compact-text"
            ><span class="compact-name">{{ line.name }}</span
            ><span class="compact-route"
              ><app-icon name="route" />{{ line.origin }} → {{ line.destination }}</span
            ></span
          >
        </button>
        @if (line.buses.length) {
          <span class="compact-buses" [attr.aria-label]="line.buses.length + ' ônibus'"
            ><app-icon name="bus-side" />{{ line.buses.length }}</span
          >
        }
        <button
          type="button"
          class="compact-favorite"
          (click)="onToggleFavorite()"
          [disabled]="favoriteDisabled"
          [attr.aria-pressed]="favoriteActive"
          [attr.aria-label]="
            favoriteActive
              ? 'Abrir favoritos da linha ' + line.code
              : 'Favoritar linha ' + line.code
          "
        >
          <app-icon name="heart" />
        </button>
        <button
          type="button"
          class="compact-chevron"
          (click)="onViewDetails()"
          [attr.aria-label]="'Abrir linha ' + line.code"
        >
          ›
        </button>
      </article>
    } @else {
      <div
        class="bg-[var(--bg-card)] p-5 rounded-2xl border border-[var(--border)] hover:shadow-md transition-shadow group"
      >
        <div class="flex justify-between items-start mb-4">
          <span
            class="bg-[var(--primary-soft)] text-[var(--primary)] px-3 py-1 rounded-lg font-bold text-lg"
          >
            {{ line.code }}
          </span>
          <button
            (click)="onToggleFavorite()"
            class="p-2 rounded-full hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
            [class.favorite-active]="line.isFavorite"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <polygon
                points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
              />
            </svg>
          </button>
        </div>
        <h3 class="font-bold text-lg mb-1">{{ line.name }}</h3>
        <div class="flex items-center gap-2 text-[var(--text-muted)] text-sm mb-6">
          <span class="truncate">{{ line.origin }}</span>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
          <span class="truncate">{{ line.destination }}</span>
        </div>
        <button
          (click)="onViewDetails()"
          class="w-full bg-[var(--bg-input)] group-hover:bg-[var(--primary)] group-hover:text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          Ver Detalhes
        </button>
      </div>
    }
  `,
})
export class LineCardComponent {
  @Input() line!: BusLine;
  @Input() compact = false;
  @Input() iconLeading = false;
  @Input() homeFeed = false;
  @Input() showFeedDestination = false;
  @Input() translucent = false;
  @Input() removableFavorite = false;
  @Input() presentation: LineCardPresentation | null = null;
  get homeFeedMetrics() {
    return this.metrics.filter((metric) =>
      ['arrival', 'distance', 'estimated'].includes(metric.kind),
    );
  }
  get homeFeedLabel() {
    const details = this.homeFeedMetrics
      .map(
        (metric) => `${metric.label}: ${metric.value}${metric.detail ? ', ' + metric.detail : ''}`,
      )
      .join('. ');
    return `Ver detalhes da linha ${this.line.code}, ${this.line.name}. ${details || 'Sem previsão'}`;
  }
  get homeDestination() {
    return this.line.destination.trim() || this.line.name.trim();
  }
  get homeMetrics() {
    const metrics = this.metrics;
    return {
      arrival: metrics.find((metric) => metric.kind === 'arrival'),
      distance: metrics.find((metric) => metric.kind === 'distance'),
      // An observed vehicle timestamp is not an estimated arrival time.
      time: metrics.find((metric) => metric.kind === 'estimated'),
      frequency: metrics.find((metric) => metric.kind === 'frequency'),
    };
  }
  get metrics() {
    return lineCardMetrics(this.presentation);
  }
  @Input() favoriteActive = false;
  @Input() favoriteDisabled = false;
  @Output() viewDetails = new EventEmitter<BusLine>();
  @Output() toggleFavorite = new EventEmitter<BusLine>();

  onViewDetails() {
    this.viewDetails.emit(this.line);
  }

  onToggleFavorite() {
    this.toggleFavorite.emit(this.line);
  }
}
