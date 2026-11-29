import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { OperationalJourneyPatternsResponseSchema } from '../../core/schemas/journey-pattern.schema';
import { JourneyPatternsService } from '../../core/services/journey-patterns.service';
import { RealtimeService } from '../../core/services/real-time.service';
import { operationalJourneyFixture } from '../../../testing/fixtures/journey-pattern.fixture';
import { HomeLineMap } from './home-line-map';

describe('HomeLineMap operational integration', () => {
  const journeys = { getOperational: vi.fn(), getPreview: vi.fn() };
  const realtime = { getBuses: vi.fn() };
  const bus = {
    prefix: 'unit-bus',
    lat: -23.55,
    lng: -46.63,
    accessible: false,
    status: 'moving' as const,
  };
  const response = () =>
    OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture());
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    journeys.getOperational.mockReturnValue(of(response()));
    realtime.getBuses.mockReturnValue(of([bus]));
    TestBed.configureTestingModule({
      providers: [
        HomeLineMap,
        { provide: JourneyPatternsService, useValue: journeys },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('loads only the selected internal ID, keeps GTFS vertices/stops and polls positions every 10s', () => {
    const model = TestBed.inject(HomeLineMap);
    model.load(7);
    expect(journeys.getOperational).toHaveBeenCalledExactlyOnceWith(7);
    expect(journeys.getPreview).not.toHaveBeenCalled();
    expect(model.pattern()?.geometry).toEqual(response().data.patterns[0].geometry);
    expect(model.pattern()?.stops.map((stop) => stop.pattern_sequence)).toEqual([0, 20, 35]);
    expect(model.buses()).toEqual([bus]);
    vi.advanceTimersByTime(9999);
    expect(realtime.getBuses).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(realtime.getBuses).toHaveBeenCalledTimes(2);
    expect(journeys.getOperational).toHaveBeenCalledTimes(1);
    model.load(7);
    expect(journeys.getOperational).toHaveBeenCalledTimes(1);
  });

  it('cancels obsolete geometry and in-flight positions on line change and disposal', () => {
    const geometry = new Subject<ReturnType<typeof response>>();
    const positions = new Subject<(typeof bus)[]>();
    journeys.getOperational.mockReturnValueOnce(geometry);
    realtime.getBuses.mockReturnValueOnce(positions);
    const model = TestBed.inject(HomeLineMap);
    model.load(7);
    expect(geometry.observed && positions.observed).toBe(true);
    vi.advanceTimersByTime(20000);
    expect(realtime.getBuses).toHaveBeenCalledTimes(1);
    model.load(8);
    expect(geometry.observed || positions.observed).toBe(false);
    expect(realtime.getBuses).toHaveBeenLastCalledWith(8, { strict: true });
    model.load(null);
    expect(model.pattern()).toBeNull();
    expect(model.buses()).toEqual([]);
    const count = realtime.getBuses.mock.calls.length;
    vi.advanceTimersByTime(20000);
    expect(realtime.getBuses).toHaveBeenCalledTimes(count);
    model.load(7);
    TestBed.resetTestingModule();
    const beforeDestroy = realtime.getBuses.mock.calls.length;
    vi.advanceTimersByTime(20000);
    expect(realtime.getBuses).toHaveBeenCalledTimes(beforeDestroy);
  });

  it('keeps unavailable GTFS separate from live positions and recovers polling after HTTP failure', () => {
    const unavailable = response();
    unavailable.data.status = 'unavailable';
    unavailable.data.reason = 'no_active_confirmed_pattern';
    unavailable.data.patterns = [];
    journeys.getOperational.mockReturnValueOnce(of(unavailable));
    realtime.getBuses.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    const model = TestBed.inject(HomeLineMap);
    model.load(7);
    expect(model.journeyState()).toBe('unavailable');
    expect(model.pattern()).toBeNull();
    expect(model.vehicleState()).toBe('error');
    expect(model.vehicleMessage()).toContain('503');
    vi.advanceTimersByTime(10000);
    expect(model.vehicleState()).toBe('available');
    expect(model.buses()).toEqual([bus]);
    expect(model.journeyState()).toBe('unavailable');
    expect(journeys.getPreview).not.toHaveBeenCalled();
  });

  it('switches confirmed variants without requesting positions again or merging shapes', () => {
    const data = response();
    const first = data.data.patterns[0];
    data.data.patterns.push({
      ...first,
      pattern_id: 902,
      variant_id: 902,
      headsign: 'Outra variante',
    });
    journeys.getOperational.mockReturnValueOnce(of(data));
    const model = TestBed.inject(HomeLineMap);
    model.load(7);
    model.selectPattern('90:902');
    expect(model.pattern()?.pattern_id).toBe(902);
    model.selectPattern('unknown');
    expect(model.pattern()?.pattern_id).toBe(902);
    expect(realtime.getBuses).toHaveBeenCalledTimes(1);
  });

  it('can delegate the fleet to the shared Home clock, including on retry', () => {
    const model = TestBed.inject(HomeLineMap);
    model.load(7, false);
    model.retry();
    vi.advanceTimersByTime(30000);
    expect(journeys.getOperational).toHaveBeenCalledTimes(2);
    expect(realtime.getBuses).not.toHaveBeenCalled();
    expect(model.pattern()).not.toBeNull();
  });
});
