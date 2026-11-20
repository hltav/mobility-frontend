import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';
import { JourneyPattern, OperationalJourneyPatternsResponse, PreviewJourneyPatternsResponse } from '../../core/schemas/journey-pattern.schema';
import { JourneyPatternsService, JOURNEY_PREVIEW_CONFIG } from '../../core/services/journey-patterns.service';
import { localJourneyPreviewRoutes } from '../../core/services/local-journey-preview.config';

@Injectable()
export class LineJourneyPatterns {
  private readonly api = inject(JourneyPatternsService);
  private readonly config = inject(JOURNEY_PREVIEW_CONFIG);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private revision = 0;
  readonly patterns = signal<JourneyPattern[]>([]);
  private readonly selectedKey = signal<string | null>(null);
  readonly value = computed(() => this.selectedKey() ?? '');
  readonly selected = computed(() => this.patterns().find((p) => this.key(p) === this.selectedKey()) ?? null);
  readonly source = signal<'operational' | 'local-preview'>('operational');
  readonly state = signal<'loading' | 'available' | 'unavailable' | 'error'>('loading');
  readonly message = signal('');

  key(pattern: JourneyPattern) { return `${pattern.feed_version_id}:${pattern.pattern_id}`; }
  label(pattern: JourneyPattern) {
    if (pattern.origin?.name && pattern.destination?.name) return `${pattern.origin.name} → ${pattern.destination.name}`;
    return pattern.headsign || `Percurso ${this.patterns().indexOf(pattern) + 1}`;
  }
  select(key: string) {
    if (!this.patterns().some((pattern) => this.key(pattern) === key)) return;
    this.selectedKey.set(key);
  }
  load(lineDatabaseId: number) {
    const revision = ++this.revision;
    this.request?.unsubscribe();
    this.patterns.set([]);
    this.selectedKey.set(null);
    this.state.set('loading');
    this.message.set('Carregando percurso…');
    const local = !environment.production && !this.config.production && this.config.gtfsPreviewEnabled
      ? localJourneyPreviewRoutes.find((entry) => entry.lineIds.includes(lineDatabaseId)) : undefined;
    this.source.set(local ? 'local-preview' : 'operational');
    const request: Observable<OperationalJourneyPatternsResponse | PreviewJourneyPatternsResponse> = local
      ? this.api.getPreview(local.feedVersionId, local.routeDatabaseId)
      : this.api.getOperational(lineDatabaseId);
    this.request = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (revision !== this.revision) return;
        this.patterns.set(response.data.patterns);
        if (response.data.status === 'unavailable') {
          this.state.set('unavailable');
          this.message.set('Percurso oficial indisponível. Não será estimado um trajeto.');
          return;
        }
        // Presentation order only: never infer the operational direction of a vehicle.
        const first = response.data.patterns.find((pattern) => pattern.geometry_status === 'valid' && pattern.geometry)
          ?? response.data.patterns[0];
        this.selectedKey.set(first ? this.key(first) : null);
        this.state.set('available');
        this.message.set('');
      },
      error: (error: unknown) => {
        if (revision !== this.revision) return;
        this.state.set('error');
        this.message.set(error instanceof HttpErrorResponse
          ? `Não foi possível carregar o percurso (HTTP ${error.status}).`
          : 'Não foi possível validar os dados do percurso.');
      },
    });
  }
}
