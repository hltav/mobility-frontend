import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BusLine } from '../../core/schemas/bus-line.schema';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import { RealtimeService } from '../../core/services/real-time.service';
import { eligibleHomeLineIds, HomeAvailableVehicles } from './home-available-vehicles';

const line = (id: number, direction: 1 | 2 = 1): BusLine => ({
  id,
  database_id: id,
  sptrans_id: 1000 + id,
  code: 'fixture-same-code',
  direction,
  name: 'Fixture',
  origin: 'A',
  destination: 'B',
  buses: [],
  isFavorite: false,
});
const bus = (prefix: string): RealTimeBus => ({
  prefix,
  lat: -23.55,
  lng: -46.63,
  status: 'moving',
  accessible: false,
});

describe('Home vehicle polling with position envelopes', () => {
  it('preserves the last valid positions for the affected line and recovers on the next cycle', () => {
    vi.useFakeTimers();
    try {
      TestBed.configureTestingModule({
        providers: [HomeAvailableVehicles, provideHttpClient(), provideHttpClientTesting()],
      });
      const model = TestBed.inject(HomeAvailableVehicles);
      const http = TestBed.inject(HttpTestingController);
      const request = (id: number) => http.expectOne(`${environment.apiUrl}/lines/${id}/buses`);
      const initial = bus('unit-first');
      const updated = { ...initial, lat: -23.54 };

      model.load([line(1), line(2)]);
      request(1).flush({ data: [initial] });
      request(2).flush({ data: [bus('unit-second')] });
      expect(model.buses()).toHaveLength(2);

      vi.advanceTimersByTime(10000);
      request(1).flush({ data: null });
      request(2).flush({ data: [] });
      expect(model.errors().get(1)).toBe('invalid_position_contract');
      expect(model.errors().size).toBe(1);
      expect(model.buses()).toEqual([initial]);

      vi.advanceTimersByTime(10000);
      request(1).flush({ data: [updated] });
      request(2).flush({ data: [] });
      expect(model.errors().size).toBe(0);
      expect(model.buses()).toEqual([updated]);

      vi.advanceTimersByTime(10000);
      request(1).flush({ data: [] });
      request(2).flush({ data: [] });
      expect(model.buses()).toEqual([]);
      expect(model.errors().size).toBe(0);
      http.verify();
    } finally {
      TestBed.resetTestingModule();
      vi.useRealTimers();
    }
  });
});
describe('Home automatic available-line vehicles', () => {
  const realtime = { getBuses: vi.fn() };
  beforeEach(() => {
    vi.useFakeTimers();
    realtime.getBuses.mockReset().mockImplementation((id: number) => of([bus(`bus-${id}`)]));
    TestBed.configureTestingModule({
      providers: [HomeAvailableVehicles, { provide: RealtimeService, useValue: realtime }],
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('uses only valid internal IDs, keeps operational directions distinct and caps unique lines at three', () => {
    expect(
      eligibleHomeLineIds([
        { ...line(9), database_id: null },
        line(1),
        line(1),
        line(2, 2),
        line(3),
        line(4),
      ]),
    ).toEqual([1, 2, 3]);
    const model = TestBed.inject(HomeAvailableVehicles);
    model.load([line(1), line(2, 2), line(3)]);
    expect(realtime.getBuses.mock.calls).toEqual([
      [1, { strict: true }],
      [2, { strict: true }],
      [3, { strict: true }],
    ]);
    expect(model.buses().map((item) => item.prefix)).toEqual(['bus-1', 'bus-2', 'bus-3']);
    model.load([line(3), line(2, 2), line(1), line(1)]);
    vi.advanceTimersByTime(9999);
    expect(realtime.getBuses).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1);
    expect(realtime.getBuses).toHaveBeenCalledTimes(6);
  });

  it('limits concurrency to two and never overlaps polling cycles', () => {
    const first = new Subject<RealTimeBus[]>();
    const second = new Subject<RealTimeBus[]>();
    realtime.getBuses.mockReturnValueOnce(first).mockReturnValueOnce(second);
    const model = TestBed.inject(HomeAvailableVehicles);
    model.load([line(1), line(2), line(3)]);
    expect(realtime.getBuses).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(20000);
    expect(realtime.getBuses).toHaveBeenCalledTimes(2);
    first.next([bus('first')]);
    first.complete();
    expect(realtime.getBuses).toHaveBeenCalledTimes(3);
    second.next([bus('second')]);
    second.complete();
    expect(model.buses()).toHaveLength(3);
    expect(model.loading()).toBe(false);
  });

  it('cancels removed lines, ignores obsolete responses and stops on empty lists or destruction', () => {
    const pending = new Subject<RealTimeBus[]>();
    realtime.getBuses.mockReturnValueOnce(pending);
    const model = TestBed.inject(HomeAvailableVehicles);
    model.load([line(1)]);
    expect(pending.observed).toBe(true);
    model.load([line(2)]);
    expect(pending.observed).toBe(false);
    pending.next([bus('obsolete')]);
    expect(model.buses().map((item) => item.prefix)).toEqual(['bus-2']);
    model.load([]);
    expect(model.buses()).toEqual([]);
    const calls = realtime.getBuses.mock.calls.length;
    vi.advanceTimersByTime(20000);
    expect(realtime.getBuses).toHaveBeenCalledTimes(calls);
    model.load([line(3)]);
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(20000);
    expect(realtime.getBuses).toHaveBeenCalledTimes(calls + 1);
  });

  it('isolates line failures, recovers next cycle and deduplicates real vehicle prefixes', () => {
    realtime.getBuses
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValueOnce(of([bus('shared')]))
      .mockReturnValueOnce(of([bus('shared')]));
    const model = TestBed.inject(HomeAvailableVehicles);
    model.load([line(1), line(2), line(3)]);
    expect(model.errors().get(1)).toBe('HTTP 503');
    expect(model.buses()).toEqual([bus('shared')]);
    vi.advanceTimersByTime(10000);
    expect(model.errors().size).toBe(0);
    expect(model.buses()).toHaveLength(3);
  });
});
