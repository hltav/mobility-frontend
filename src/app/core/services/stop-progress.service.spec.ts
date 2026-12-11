import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import {
  projectedStopProgressFixture,
  stopProgressFixture,
} from '../../../testing/fixtures/stop-progress.fixture';
import { StopProgressResponse } from '../schemas/stop-progress.schema';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { AuthService } from './auth.service';
import { JOURNEY_PREVIEW_CONFIG } from './journey-patterns.service';
import { StopProgressService } from './stop-progress.service';

describe('StopProgressService', () => {
  let api: StopProgressService;
  let http: HttpTestingController;
  let config: { production: boolean; gtfsPreviewEnabled: boolean };
  const auth = { getToken: () => 'test-token', invalidateSession: vi.fn() };
  beforeEach(() => {
    config = { production: false, gtfsPreviewEnabled: true };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: JOURNEY_PREVIEW_CONFIG, useValue: config },
        { provide: AuthService, useValue: auth },
      ],
    });
    api = TestBed.inject(StopProgressService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses the operational internal ID and existing Bearer authentication', () => {
    let result: unknown;
    api.getOperational(7).subscribe((value) => (result = value));
    const request = http.expectOne(`${environment.apiUrl}/v1/lines/7/vehicles/stop-progress`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(stopProgressFixture());
    expect(result).toMatchObject({ data: { mode: 'operational' } });
    http.expectNone((request) => request.url.includes('/stops/select'));
  });
  it('requests the selected prefix and accepts the PHP response for the whole line', () => {
    const raw = stopProgressFixture();
    const selected = raw.data.vehicles[0];
    const other = { ...selected, vehicle_prefix: 'another-vehicle' };
    const results: StopProgressResponse[] = [];
    api.getOperational(7, selected.vehicle_prefix).subscribe((value) => results.push(value));
    const request = http.expectOne(
      (req) => req.url === `${environment.apiUrl}/v1/lines/7/vehicles/stop-progress`,
    );
    expect(request.request.params.get('vehicle_prefix')).toBe(selected.vehicle_prefix);
    request.flush({ data: { ...raw.data, vehicles: [other, selected] } });
    expect(results).toHaveLength(1);
    expect(results[0].data.vehicles.map((vehicle) => vehicle.vehicle_prefix)).toEqual([
      selected.vehicle_prefix,
    ]);
  });
  it('retains vehicle progress when Laravel reports sub-metre noise in future stop projections', () => {
    const raw = projectedStopProgressFixture();
    const upcoming = raw.data.vehicles[0].upcoming_stops;
    upcoming[1] = { ...upcoming[1], progress_fraction: 0.5995, distance_remaining_m: 349.5 };
    const results: StopProgressResponse[] = [];
    api.getOperational(7).subscribe((value) => results.push(value));
    const request = http.expectOne(`${environment.apiUrl}/v1/lines/7/vehicles/stop-progress`);
    expect(request.request.method).toBe('GET');
    request.flush(raw);
    expect(results).toHaveLength(1);
    expect(results[0].data.vehicles[0].vehicle_prefix).toBe(raw.data.vehicles[0].vehicle_prefix);
    expect(results[0].data.vehicles[0].next_stop?.gtfs_stop_id).toBe('B');
    expect(results[0].data.vehicles[0].remaining_distance_m).toBe(350);
    expect(results[0].data.vehicles[0].upcoming_stops).toEqual(upcoming);
    http.expectNone((request) => request.method === 'POST');
  });
  it('uses explicit preview identities without direction inference', () => {
    api.getPreview(90, 901, 7).subscribe();
    http
      .expectOne(
        `${environment.apiUrl}/v1/gtfs/preview/feeds/90/patterns/901/lines/7/vehicles/stop-progress`,
      )
      .flush(stopProgressFixture(7, 'preview'));
  });
  it.each([401, 403])('preserves HTTP %s without preview fallback', (status) => {
    let failure: unknown;
    api.getOperational(7).subscribe({ error: (value: unknown) => (failure = value) });
    http
      .expectOne(`${environment.apiUrl}/v1/lines/7/vehicles/stop-progress`)
      .flush({}, { status, statusText: 'Denied' });
    expect(failure).toMatchObject({ status });
    http.expectNone((request) => request.url.includes('/preview/'));
  });
  it('blocks preview in production and when not explicitly enabled', () => {
    for (const values of [
      { production: true, gtfsPreviewEnabled: true },
      { production: false, gtfsPreviewEnabled: false },
    ]) {
      Object.assign(config, values);
      let failure: unknown;
      api.getPreview(90, 901, 7).subscribe({ error: (value: unknown) => (failure = value) });
      expect(failure).toBeInstanceOf(Error);
    }
    http.expectNone(() => true);
  });
  it('rejects rows from another operational line', () => {
    let failure: unknown;
    api.getOperational(7).subscribe({ error: (value: unknown) => (failure = value) });
    http
      .expectOne(`${environment.apiUrl}/v1/lines/7/vehicles/stop-progress`)
      .flush(stopProgressFixture(8));
    expect(failure).toBeInstanceOf(Error);
  });
});
