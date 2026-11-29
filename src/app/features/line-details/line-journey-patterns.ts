import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';
import { LineJourneyPattern, LinePreviewJourneyPatternsResponse } from '../../core/schemas/journey-pattern.schema';
import { ExpectedLineIdentity, JourneyPatternsService } from '../../core/services/journey-patterns.service';

@Injectable()
export class LineJourneyPatterns {
  private readonly api = inject(JourneyPatternsService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private revision = 0;
  readonly lineIdentity = signal<LinePreviewJourneyPatternsResponse['data']['line'] | null>(null);
  readonly patterns = signal<LineJourneyPattern[]>([]);
  private readonly selectedKey = signal<string | null>(null);
  readonly value = computed(() => this.selectedKey() ?? '');
  readonly selected = computed(() => this.patterns().find((p) => this.key(p) === this.selectedKey()) ?? null);
  readonly state = signal<'loading' | 'available' | 'unavailable' | 'error'>('loading');
  readonly message = signal('');
  readonly reason = signal<LinePreviewJourneyPatternsResponse['data']['reason']>(null);

  key(pattern: LineJourneyPattern) { return `${pattern.feed_version_id}:${pattern.pattern_id}`; }
  label(pattern: LineJourneyPattern) {
    if (pattern.origin?.name && pattern.destination?.name) return `${pattern.origin.name} → ${pattern.destination.name}`;
    return pattern.headsign || `Percurso ${this.patterns().indexOf(pattern) + 1}`;
  }
  select(key: string) {
    if (!this.patterns().some((pattern) => this.key(pattern) === key)) return;
    this.selectedKey.set(key);
  }
  clear() {
    ++this.revision;
    this.request?.unsubscribe();
    this.lineIdentity.set(null);
    this.patterns.set([]);
    this.selectedKey.set(null);
    this.state.set('loading');
    this.message.set('');
    this.reason.set(null);
  }
  load(lineDatabaseId: number, options: { preview?: ExpectedLineIdentity; retainedKey?: string } = {}) {
    this.clear();
    const revision = this.revision;
    this.message.set('Carregando percurso…');
    const request: Observable<LinePreviewJourneyPatternsResponse> = options.preview
      ? this.api.getLinePreview(lineDatabaseId, options.preview)
      : this.api.getOperational(lineDatabaseId);
    this.request = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (revision !== this.revision) return;
        this.lineIdentity.set(response.data.line ?? null);
        this.patterns.set(response.data.patterns);
        this.reason.set(response.data.reason);
        if (response.data.status === 'unavailable') {
          this.state.set('unavailable');
          this.message.set('Percurso oficial indisponível. Não será estimado um trajeto.');
          return;
        }
        // Presentation order only: never infer the operational direction of a vehicle.
        const first = response.data.patterns.find((pattern) => this.key(pattern) === options.retainedKey)
          ?? response.data.patterns.find((pattern) => pattern.geometry_status === 'valid' && pattern.geometry)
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
