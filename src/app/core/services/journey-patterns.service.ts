import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { defer, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  JourneyInternalIdSchema,
  OperationalJourneyPatternsResponseSchema,
  PreviewJourneyPatternsResponseSchema,
} from '../schemas/journey-pattern.schema';

export const JOURNEY_PREVIEW_CONFIG = new InjectionToken<{
  production: boolean;
  gtfsPreviewEnabled: boolean;
}>('JOURNEY_PREVIEW_CONFIG', { providedIn: 'root', factory: () => environment });

@Injectable({ providedIn: 'root' })
export class JourneyPatternsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(JOURNEY_PREVIEW_CONFIG);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/v1`;

  getOperational(lineDatabaseId: number) {
    return defer(() => {
      const id = JourneyInternalIdSchema.parse(lineDatabaseId);
      return this.http.get<unknown>(`${this.base}/lines/${id}/journey-patterns`).pipe(
        map((payload) => {
          const response = OperationalJourneyPatternsResponseSchema.parse(payload);
          if (response.data.line.id !== id) throw new Error('Unexpected operational line identity.');
          return response;
        }),
      );
    });
  }

  getPreview(feedVersionId: number, gtfsRouteDatabaseId: number) {
    return defer(() => {
      if (environment.production || this.config.production || !this.config.gtfsPreviewEnabled) {
        return throwError(() => new Error('GTFS preview is disabled.'));
      }
      const feed = JourneyInternalIdSchema.parse(feedVersionId);
      const route = JourneyInternalIdSchema.parse(gtfsRouteDatabaseId);
      return this.http.get<unknown>(
        `${this.base}/gtfs/preview/feeds/${feed}/routes/${route}/journey-patterns`,
      ).pipe(map((payload) => {
        const response = PreviewJourneyPatternsResponseSchema.parse(payload);
        if (response.data.feed_version_id !== feed || response.data.route_id !== route) {
          throw new Error('Unexpected preview feed/route identity.');
        }
        return response;
      }));
    });
  }
}
