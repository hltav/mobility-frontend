import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { catchError, defer, map, of, throwError } from 'rxjs';
import type { OperationalJourneyPatternsResponse } from '../schemas/journey-pattern.schema';
import { environment } from '../../../environments/environment';
import {
  JourneyInternalIdSchema,
  OperationalJourneyPatternsResponseSchema,
  PreviewJourneyPatternsResponseSchema,
  LinePreviewJourneyPatternsResponseSchema,
} from '../schemas/journey-pattern.schema';
type LineIdentity = OperationalJourneyPatternsResponse['data']['line'];
export interface ExpectedLineIdentity {
  sptransId?: number | null;
  direction?: 1 | 2 | null;
}

function matchesLine(line: LineIdentity, id: number, expected?: ExpectedLineIdentity) {
  return line.id === id &&
    (expected?.sptransId == null || line.sptrans_line_id === expected.sptransId) &&
    (expected?.direction == null || line.sptrans_direction === expected.direction);
}

export const JOURNEY_PREVIEW_CONFIG = new InjectionToken<{
  production: boolean;
  gtfsPreviewEnabled: boolean;
}>('JOURNEY_PREVIEW_CONFIG', { providedIn: 'root', factory: () => environment });

@Injectable({ providedIn: 'root' })
export class JourneyPatternsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(JOURNEY_PREVIEW_CONFIG);
  private readonly base = `${environment.apiUrl.replace(/\/$/, '')}/v1`;

  getOperational(lineId: number) {
    return this.requestLine(lineId, OperationalJourneyPatternsResponseSchema);
  }

  getLinePreview(lineId: number, expected?: ExpectedLineIdentity) {
    return defer(() => {
      if (environment.production || this.config.production || !this.config.gtfsPreviewEnabled) {
        return throwError(() => new Error('GTFS preview is disabled.'));
      }
      return this.requestLine(lineId, LinePreviewJourneyPatternsResponseSchema, { preview: 1 }, expected).pipe(
        catchError((error: unknown) => {
          // Laravel returns the same envelope for conflicts, with an empty candidate list.
          if (error instanceof HttpErrorResponse && error.status === 409) {
            const parsed = LinePreviewJourneyPatternsResponseSchema.safeParse(error.error);
            if (parsed.success) {
              const { data } = parsed.data;
              if (matchesLine(data.line, lineId, expected) && data.mode === 'preview' &&
                  (data.reason === 'ambiguous_gtfs_derivation' || data.reason === 'ambiguous_gtfs_preview_candidate')) {
                return of(parsed.data);
              }
            }
          }
          return throwError(() => error);
        }),
      );
    });
  }

  private requestLine<T extends { data: { line: LineIdentity } }>(
    lineId: number,
    schema: { parse(payload: unknown): T },
    params?: { preview: number },
    expected?: ExpectedLineIdentity,
  ) {
    return defer(() => {
      const id = JourneyInternalIdSchema.parse(lineId);
      return this.http.get<unknown>(`${this.base}/lines/${id}/journey-patterns`, { params }).pipe(
        map((payload) => {
          const response = schema.parse(payload);
          if (!matchesLine(response.data.line, id, expected)) throw new Error('Unexpected operational line identity.');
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
