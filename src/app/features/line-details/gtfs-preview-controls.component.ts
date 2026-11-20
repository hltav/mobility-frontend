import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { JourneyInternalIdSchema, PreviewJourneyPattern } from '../../core/schemas/journey-pattern.schema';
import { GtfsPreviewSelection } from '../../core/services/gtfs-preview-selection';
import { JOURNEY_PREVIEW_CONFIG, JourneyPatternsService } from '../../core/services/journey-patterns.service';

@Component({
  selector: 'app-gtfs-preview-controls',
  standalone: true,
  imports: [FormsModule],
  template: `@if (enabled) {
    <section aria-label="Prévia local GTFS">
      <p>Prévia GTFS local — sem associação confirmada aos veículos SPTrans.</p>
      <form (ngSubmit)="load()">
        <label for="gtfs-feed">Feed interno</label>
        <input id="gtfs-feed" name="feed" type="number" min="1" required [ngModel]="feedId()" (ngModelChange)="feedId.set($event)" />
        <label for="gtfs-route">Rota GTFS interna</label>
        <input id="gtfs-route" name="route" type="number" min="1" required [ngModel]="routeId()" (ngModelChange)="routeId.set($event)" />
        <button type="submit" [attr.aria-busy]="loading()">{{ loading() ? 'Carregando…' : 'Carregar prévia' }}</button>
      </form>
      @if (message()) { <p role="status">{{ message() }}</p> }
      @if (selection.patterns().length) {
        <label for="gtfs-pattern">Journey pattern recebido</label>
        <select id="gtfs-pattern" [ngModel]="selection.selectedPattern()?.pattern_id ?? null" (ngModelChange)="select($event)">
          <option [ngValue]="null">Selecione um percurso</option>
          @for (pattern of selection.patterns(); track pattern.pattern_id) {
            <option [ngValue]="pattern.pattern_id">Pattern {{ pattern.pattern_id }} • GTFS {{ pattern.gtfs_direction_id ?? 'não informado' }} • {{ pattern.origin?.name }} → {{ pattern.destination?.name }}</option>
          }
        </select>
      }
      @if (selection.selectedPattern(); as pattern) {
        <p>{{ pattern.stops.length }} paradas • {{ pattern.geometry ? pattern.geometry.coordinates.length : 0 }} coordenadas</p>
        @if (!pattern.geometry) { <p role="status">Geometria indisponível; nenhuma rota será estimada.</p> }
      }
      <button type="button" (click)="close()">Sair da prévia</button>
    </section>
  }`,
  styles: [`section{margin:12px 0;padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--bg-card);color:var(--text-main);font-size:12px}form{display:grid;gap:6px}input,select,button{min-height:44px;max-width:100%;border:1px solid var(--border);border-radius:8px;background:var(--bg-card);color:var(--text-main);padding:8px}select{width:100%}p{margin:6px 0}ol{max-height:180px;overflow:auto}`],
})
export class GtfsPreviewControlsComponent {
  private readonly api = inject(JourneyPatternsService);
  private readonly config = inject(JOURNEY_PREVIEW_CONFIG);
  private readonly destroyRef = inject(DestroyRef);
  readonly enabled = !environment.production && !this.config.production && this.config.gtfsPreviewEnabled;
  readonly activeChange = output<boolean>();
  readonly patternChange = output<PreviewJourneyPattern | null>();
  readonly selection = new GtfsPreviewSelection();
  readonly feedId = signal<number | null>(null);
  readonly routeId = signal<number | null>(null);
  readonly loading = signal(false);
  readonly message = signal('');
  private request?: Subscription;
  private revision = 0;

  load() {
    if (!this.enabled) return;
    const feed = JourneyInternalIdSchema.safeParse(this.feedId());
    const route = JourneyInternalIdSchema.safeParse(this.routeId());
    if (!feed.success || !route.success) {
      this.message.set('Informe IDs internos positivos de feed e rota GTFS.');
      return;
    }
    const revision = ++this.revision;
    this.request?.unsubscribe();
    this.selection.setResponse(null);
    this.activeChange.emit(true);
    this.patternChange.emit(null);
    this.loading.set(true);
    this.message.set('');
    this.request = this.api.getPreview(feed.data, route.data)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (response) => {
          if (revision !== this.revision) return;
          this.selection.setResponse(response);
          this.loading.set(false);
          this.message.set(response.data.status === 'unavailable'
            ? 'Prévia indisponível para este feed/rota.'
            : 'Prévia carregada. Nenhum percurso desenhado até selecionar explicitamente um pattern.');
        },
        error: (error: unknown) => {
          if (revision !== this.revision) return;
          this.loading.set(false);
          this.message.set(error instanceof HttpErrorResponse
            ? `Falha HTTP ${error.status} ao carregar a prévia.`
            : 'Contrato GTFS inválido ou prévia indisponível.');
        },
      });
  }

  select(patternId: number | null) {
    this.selection.selectPattern(patternId);
    this.patternChange.emit(this.selection.selectedPattern());
  }

  close() {
    ++this.revision;
    this.request?.unsubscribe();
    this.selection.setResponse(null);
    this.loading.set(false);
    this.message.set('');
    this.patternChange.emit(null);
    this.activeChange.emit(false);
  }
}
