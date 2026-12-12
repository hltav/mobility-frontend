import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import * as z from 'zod';
import { environment } from '../../../environments/environment';
import { RealTimeBus, RealTimeBusSchema } from '../schemas/real-timeBus.schema';

const positionItems = z.array(z.unknown());
const wrappedPositions = z.object({ data: positionItems });
const compatiblePositions = z.union([wrappedPositions, positionItems]);
const strictPositionItems = z.array(
  RealTimeBusSchema.refine(
    (bus) =>
      Number.isFinite(bus.lat) &&
      Number.isFinite(bus.lng) &&
      Math.abs(bus.lat) <= 90 &&
      Math.abs(bus.lng) <= 180,
  ),
);

export class InvalidPositionsEnvelopeError extends Error {
  constructor(cause: z.ZodError) {
    super('Envelope de posições inválido.', { cause });
    this.name = 'InvalidPositionsEnvelopeError';
  }
}

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  getBuses(lineId: number, options?: { strict: boolean }): Observable<RealTimeBus[]> {
    return this.http.get<unknown>(`${this.apiUrl}/lines/${lineId}/buses`).pipe(
      map((response) => {
        const envelope = options?.strict ? wrappedPositions : compatiblePositions;
        const parsed = envelope.safeParse(response);
        if (!parsed.success) throw new InvalidPositionsEnvelopeError(parsed.error);

        const data = Array.isArray(parsed.data) ? parsed.data : parsed.data.data;
        if (options?.strict) return strictPositionItems.parse(data);
        return data
          .map((bus) => RealTimeBusSchema.safeParse(bus))
          .filter((result) => result.success)
          .map((result) => result.data);
      }),
    );
  }
}
