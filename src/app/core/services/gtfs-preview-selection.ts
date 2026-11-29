import { computed, signal } from '@angular/core';
import { PreviewJourneyPatternsResponse } from '../schemas/journey-pattern.schema';

// Local, per-consumer selection. No query, persistence or operational fallback.
export class GtfsPreviewSelection {
  private readonly response = signal<PreviewJourneyPatternsResponse | null>(null);
  private readonly selectedId = signal<number | null>(null);
  readonly patterns = computed(() => this.response()?.data.patterns ?? []);
  readonly selectedPattern = computed(() =>
    this.patterns().find((pattern) => pattern.pattern_id === this.selectedId()) ?? null,
  );

  setResponse(response: PreviewJourneyPatternsResponse | null) {
    this.selectedId.set(null);
    this.response.set(response);
  }

  selectPattern(patternId: number | null) {
    if (patternId !== null && !this.patterns().some((pattern) => pattern.pattern_id === patternId)) {
      throw new Error('Pattern is not part of the received preview.');
    }
    this.selectedId.set(patternId);
  }
}
