import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import {
  localRoute971Fixture,
  operationalJourneyFixture,
} from '../../../../testing/fixtures/journey-pattern.fixture';
import {
  projectedStopProgressFixture,
  stopProgressFixture,
} from '../../../../testing/fixtures/stop-progress.fixture';
import {
  OperationalJourneyPatternsResponseSchema,
  PreviewJourneyPatternsResponseSchema,
} from '../../../core/schemas/journey-pattern.schema';
import { StopProgressResponseSchema } from '../../../core/schemas/stop-progress.schema';
import { localStopProgressPreviewPairs as productionPairs } from '../../../core/services/local-journey-preview.config.prod';
import { StopProgressService } from '../../../core/services/stop-progress.service';
import {
  LineStopProgress,
  ProgressContext,
  selectedStopProgress,
  stopProgressPresentation,
} from '../line-stop-progress';

const pattern = () =>
  OperationalJourneyPatternsResponseSchema.parse(operationalJourneyFixture()).data.patterns[0];
const response = () => StopProgressResponseSchema.parse(stopProgressFixture());
const now = Date.parse('2026-11-18T12:00:00Z');
describe('Selected vehicle stop progress', () => {
  it('scopes repeated prefixes to operational line, feed and selected pattern', () => {
    const row = response().data.vehicles[0];
    expect(selectedStopProgress([row], 8, row.vehicle_prefix, pattern())).toBeNull();
    expect(
      selectedStopProgress([{ ...row, pattern_id: 902 }], 7, row.vehicle_prefix, pattern()),
    ).toBeNull();
    expect(selectedStopProgress([row, row], 7, row.vehicle_prefix, pattern())).toBeNull();
    expect(selectedStopProgress([row], 7, row.vehicle_prefix, pattern())).toBe(row);
  });
  it('identifies the next stop on a confirmed operational pattern without asserting passage', () => {
    const view = stopProgressPresentation(response().data.vehicles[0], pattern(), now);
    expect(view.label).toBe('Próxima parada: Middle');
    expect(view.confirmed).toBe(true);
    expect(view.nextStopIndex).toBe(1);
    expect(view.confidence).toBe('');
    expect(view.label).not.toContain('passou');
    expect(view.distance).toContain('350 m');
  });
  it.each(['provisional', 'ambiguous', 'unavailable', 'stale'] as const)(
    'presents %s conservatively',
    (match_status) => {
      const view = stopProgressPresentation(
        { ...response().data.vehicles[0], match_status },
        pattern(),
        now,
      );
      if (match_status === 'provisional') {
        expect(view.label).toBe('Próxima parada: Middle');
        expect(view.confirmed).toBe(false);
        expect(view.confidence).toBe('');
        expect(view.distance).toBe('Distância estimada: 350 m');
        expect(view.distance).not.toContain('pelo percurso');
      } else {
        expect(view.label).toBe('Próxima parada não identificada');
        expect(view.distance).toBeNull();
      }
    },
  );
  it('does not present missing or expired observations and next stops as current', () => {
    const row = response().data.vehicles[0];
    for (const patch of [{ next_stop: null }, { observed_at: null }])
      expect(stopProgressPresentation({ ...row, ...patch }, pattern(), now).label).toBe(
        'Próxima parada não identificada',
      );
    expect(stopProgressPresentation(row, pattern(), now + 121000).confidence).toBe(
      'Observação desatualizada',
    );
  });
  it('shows direction only with a confirmed operational association and clears mismatched patterns', () => {
    const row = response().data.vehicles[0];
    expect(stopProgressPresentation(row, pattern(), now).direction).toBe('Origin → Origin');
    expect(
      stopProgressPresentation({ ...row, match_status: 'provisional' }, pattern(), now).direction,
    ).toBeNull();
    expect(
      stopProgressPresentation({ ...row, sptrans_direction: null }, pattern(), now).direction,
    ).toBeNull();
    const mismatch = stopProgressPresentation({ ...row, pattern_id: 902 }, pattern(), now);
    expect(mismatch.nextStopIndex).toBeNull();
    expect(mismatch.direction).toBeNull();
  });
  it('cancels obsolete requests, batches refreshes and rejects older observations', () => {
    const pending = new Subject<ReturnType<typeof response>>();
    const api = {
      getOperational: vi.fn().mockReturnValueOnce(pending).mockReturnValue(of(response())),
      getPreview: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [LineStopProgress, { provide: StopProgressService, useValue: api }],
    });
    const state = TestBed.inject(LineStopProgress);
    const context: ProgressContext = {
      lineId: 7,
      vehiclePrefix: stopProgressFixture().data.vehicles[0].vehicle_prefix,
      pattern: pattern(),
      source: 'operational',
    };
    state.load(context, 1);
    state.load(context, 1);
    expect(api.getOperational).toHaveBeenCalledExactlyOnceWith(7, context.vehiclePrefix);
    state.load(null, 1);
    expect(pending.observed).toBe(false);
    pending.next(response());
    expect(state.vehicles()).toEqual([]);
    state.load(context, 2);
    const older = response();
    older.data.vehicles[0].observed_at = '2026-11-18T11:59:00Z';
    api.getOperational.mockReturnValueOnce(of(older));
    state.load(context, 3);
    expect(state.vehicles()[0].observed_at).toBe('2026-11-18T12:00:00Z');
    const duplicate = response();
    duplicate.data.vehicles[0].progress_fraction = 0.01;
    api.getOperational.mockReturnValueOnce(of(duplicate));
    state.load(context, 4);
    expect(state.vehicles()[0].progress_fraction).toBe(0.25);

    api.getOperational.mockReturnValueOnce(throwError(() => new Error('offline')));
    state.load(context, 5);
    expect(state.vehicles()).toEqual([]);
    expect(state.error()).toBe('contract');
    expect(api.getPreview).not.toHaveBeenCalled();
  });
  it('refreshes and clears ETA for the same GPS timestamp while preserving the projection', () => {
    const raw = projectedStopProgressFixture();
    const vehicle = raw.data.vehicles[0];
    const forecastResponse = (minutes: number | null, distance: number) =>
      StopProgressResponseSchema.parse({
        data: {
          ...raw.data,
          vehicles: [
            {
              ...vehicle,
              remaining_distance_m: distance,
              upcoming_stops: vehicle.upcoming_stops.map((stop, index) => ({
                ...stop,
                distance_remaining_m: index ? stop.distance_remaining_m : distance,
                eta_minutes: index ? null : minutes,
                eta_status: index || minutes === null ? 'unavailable' : 'available',
              })),
            },
          ],
        },
      });
    const api = {
      getOperational: vi
        .fn()
        .mockReturnValueOnce(of(forecastResponse(5, 350)))
        .mockReturnValueOnce(of(forecastResponse(4, 349)))
        .mockReturnValueOnce(of(forecastResponse(null, 349))),
      getPreview: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [LineStopProgress, { provide: StopProgressService, useValue: api }],
    });
    const state = TestBed.inject(LineStopProgress);
    const context: ProgressContext = {
      lineId: 7,
      vehiclePrefix: vehicle.vehicle_prefix,
      pattern: pattern(),
      source: 'operational',
    };
    state.load(context, 1);
    expect(state.vehicles()[0].upcoming_stops?.[0]?.eta_minutes).toBe(5);
    state.load(context, 2);
    expect(state.vehicles()[0].upcoming_stops?.[0]).toMatchObject({
      eta_minutes: 4,
      distance_remaining_m: 350,
    });
    state.load(context, 3);
    const row = state.vehicles()[0];
    expect(row.upcoming_stops?.[0]).toMatchObject({ eta_status: 'unavailable', eta_minutes: null });
    expect(row.progress_fraction).toBe(0.25);
    expect(row.remaining_distance_m).toBe(350);
  });
  it('discards the previous direction and its pending response for a repeated prefix', () => {
    const outboundFixture = stopProgressFixture();
    const outbound = StopProgressResponseSchema.parse(outboundFixture);
    const inbound = StopProgressResponseSchema.parse(stopProgressFixture(8));
    const row = inbound.data.vehicles[0];
    row.pattern_id = 902;
    row.sptrans_direction = 2;
    row.gtfs_direction_id = 1;
    const previous = new Subject<ReturnType<typeof response>>();
    const current = new Subject<ReturnType<typeof response>>();
    const api = {
      getOperational: vi
        .fn()
        .mockReturnValueOnce(of(outbound))
        .mockReturnValueOnce(previous)
        .mockReturnValueOnce(current),
    };
    TestBed.configureTestingModule({
      providers: [LineStopProgress, { provide: StopProgressService, useValue: api }],
    });
    const state = TestBed.inject(LineStopProgress);
    const outboundContext: ProgressContext = {
      lineId: 7,
      vehiclePrefix: outboundFixture.data.vehicles[0].vehicle_prefix,
      pattern: pattern(),
      source: 'operational',
    };
    const inboundPattern = { ...pattern(), pattern_id: 902, gtfs_direction_id: 1 as const };
    state.load(outboundContext, 1);
    expect(state.vehicles()).toEqual(outbound.data.vehicles);
    state.load(outboundContext, 2);
    expect(previous.observed).toBe(true);
    state.load({ ...outboundContext, lineId: 8, pattern: inboundPattern }, 2);
    expect(api.getOperational).toHaveBeenLastCalledWith(8, row.vehicle_prefix);
    expect(previous.observed).toBe(false);
    previous.next(outbound);
    expect(state.vehicles()).toEqual([]);
    current.next(inbound);
    expect(selectedStopProgress(state.vehicles(), 8, row.vehicle_prefix, inboundPattern)).toBe(row);
  });
  it('allows only configured local feed/pattern/line pairs and ships no production pairs', () => {
    const raw = stopProgressFixture(1, 'preview');
    const preview = StopProgressResponseSchema.parse(raw);
    const vehiclePrefix = raw.data.vehicles[0].vehicle_prefix;
    const api = { getPreview: vi.fn().mockReturnValue(of(preview)), getOperational: vi.fn() };
    TestBed.configureTestingModule({
      providers: [LineStopProgress, { provide: StopProgressService, useValue: api }],
    });
    const state = TestBed.inject(LineStopProgress);
    const patterns =
      PreviewJourneyPatternsResponseSchema.parse(localRoute971Fixture()).data.patterns;
    state.load({ lineId: 1, pattern: patterns[0], source: 'local-preview', vehiclePrefix }, 1);
    expect(api.getPreview).toHaveBeenCalledWith(1, 1655, 1);
    state.load({ lineId: 1, pattern: patterns[1], source: 'local-preview', vehiclePrefix }, 2);
    expect(api.getPreview).toHaveBeenCalledTimes(1);
    expect(state.vehicles()).toEqual([]);
    state.load({ lineId: 2, pattern: patterns[1], source: 'local-preview', vehiclePrefix }, 3);
    expect(api.getPreview).toHaveBeenLastCalledWith(1, 1656, 2);
    expect(api.getOperational).not.toHaveBeenCalled();
    expect(productionPairs).toEqual([]);
  });
});
