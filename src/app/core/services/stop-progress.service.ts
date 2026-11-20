import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { defer, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { JourneyInternalIdSchema } from '../schemas/journey-pattern.schema';
import { StopProgressResponseSchema } from '../schemas/stop-progress.schema';
import { JOURNEY_PREVIEW_CONFIG } from './journey-patterns.service';

@Injectable({ providedIn: 'root' })
export class StopProgressService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(JOURNEY_PREVIEW_CONFIG);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/v1`;
  getOperational(lineId: number) {
    return this.request(lineId);
  }
  getPreview(feedId: number, patternId: number, lineId: number) {
    return this.request(lineId, { feedId, patternId });
  }
  private request(lineId: number, preview?: { feedId: number; patternId: number }) {
    return defer(() => {
      const id = JourneyInternalIdSchema.parse(lineId);
      if (
        preview &&
        (environment.production || this.config.production || !this.config.gtfsPreviewEnabled)
      )
        throw new Error('Stop progress preview is disabled.');
      const feed = preview ? JourneyInternalIdSchema.parse(preview.feedId) : null;
      const pattern = preview ? JourneyInternalIdSchema.parse(preview.patternId) : null;
      const path = preview
        ? `/gtfs/preview/feeds/${feed}/patterns/${pattern}/lines/${id}/vehicles/stop-progress`
        : `/lines/${id}/vehicles/stop-progress`;
      return this.http.get<unknown>(`${this.base}${path}`).pipe(
        map((payload) => {
          const result = StopProgressResponseSchema.parse(payload);
          if (
            result.data.mode !== (preview ? 'preview' : 'operational') ||
            result.data.vehicles.some(
              (vehicle) =>
                vehicle.operational_line_id !== id ||
                (preview &&
                  ((vehicle.feed_version_id != null && vehicle.feed_version_id !== feed) ||
                    (vehicle.pattern_id != null && vehicle.pattern_id !== pattern))),
            )
          )
            throw new Error('Unexpected stop progress identity.');
          return result;
        }),
      );
    });
  }
}
