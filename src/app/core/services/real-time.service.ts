import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RealTimeBus, RealTimeBusSchema } from '../schemas/real-timeBus.schema';
import * as z from 'zod';

const positionsResponse = z.object({ data: z.array(RealTimeBusSchema.refine((bus) =>
  Number.isFinite(bus.lat) && Number.isFinite(bus.lng) && Math.abs(bus.lat) <= 90 && Math.abs(bus.lng) <= 180,
)) });

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  getBuses(lineId: number, options?: { strict: boolean }): Observable<RealTimeBus[]> {
    return this.http.get<unknown>(`${this.apiUrl}/lines/${lineId}/buses`).pipe(
      map((response) => {
        if (options?.strict) return positionsResponse.parse(response).data;
        const data = response && typeof response === 'object' && 'data' in response
          ? response.data || response
          : response;
        return Array.isArray(data)
          ? data
              .map((bus: unknown) => RealTimeBusSchema.safeParse(bus))
              .filter((result) => result.success)
              .map((result) => result.data)
          : [];
      }),
    );
  }
}
