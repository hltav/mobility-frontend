import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { environment as production } from '../../../environments/environment.prod';
import { operationalJourneyFixture, previewJourneyFixture } from '../../../testing/fixtures/journey-pattern.fixture';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { AuthService } from './auth.service';
import { JOURNEY_PREVIEW_CONFIG, JourneyPatternsService } from './journey-patterns.service';

describe('Journey patterns HTTP and local preview isolation', () => {
  let service: JourneyPatternsService;
  let http: HttpTestingController;
  let config: { production: boolean; gtfsPreviewEnabled: boolean };
  const auth = { getToken: () => 'unit-test-token', invalidateSession: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    config = { production: false, gtfsPreviewEnabled: true };
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      { provide: JOURNEY_PREVIEW_CONFIG, useValue: config },
      { provide: AuthService, useValue: auth },
    ] });
    service = TestBed.inject(JourneyPatternsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses only the internal operational ID and the existing Bearer interceptor', () => {
    let result: unknown;
    service.getOperational(7).subscribe((value) => result = value);
    const request = http.expectOne(`${environment.apiUrl}/v1/lines/7/journey-patterns`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer unit-test-token');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(operationalJourneyFixture());
    expect(result).toMatchObject({ data: { line: { id: 7 }, status: 'available' } });
  });

  it('reads preview with separate feed and internal GTFS route identities', () => {
    let result: unknown;
    service.getPreview(90, 900).subscribe((value) => result = value);
    const request = http.expectOne(`${environment.apiUrl}/v1/gtfs/preview/feeds/90/routes/900/journey-patterns`);
    request.flush(previewJourneyFixture());
    expect(result).toMatchObject({ data: { mode: 'preview', operational_line_id: null } });
  });

  it.each([401, 404, 422, 503])('preserves HTTP %s without making a preview fallback request', (status) => {
    let failure: unknown;
    service.getOperational(7).subscribe({ error: (error: unknown) => failure = error });
    http.expectOne(`${environment.apiUrl}/v1/lines/7/journey-patterns`)
      .flush({ message: 'unavailable' }, { status, statusText: 'Error' });
    expect(failure).toMatchObject({ status });
    http.expectNone((request) => request.url.includes('/gtfs/preview/'));
    if (status === 401) expect(auth.invalidateSession).toHaveBeenCalledOnce();
  });

  it('rejects invalid DTOs instead of returning success with empty patterns', () => {
    let failure: unknown;
    service.getOperational(7).subscribe({ error: (error: unknown) => failure = error });
    http.expectOne(`${environment.apiUrl}/v1/lines/7/journey-patterns`).flush({ data: {} });
    expect(failure).toBeInstanceOf(Error);
  });

  it('preserves a network failure without consulting the preview', () => {
    let failure: unknown;
    service.getOperational(7).subscribe({ error: (error: unknown) => failure = error });
    http.expectOne(`${environment.apiUrl}/v1/lines/7/journey-patterns`)
      .error(new ProgressEvent('error'));
    expect(failure).toMatchObject({ status: 0 });
    http.expectNone((request) => request.url.includes('/gtfs/preview/'));
  });

  it('preserves preview unavailable as a contract result', () => {
    let result: unknown;
    service.getPreview(90, 900).subscribe((value) => result = value);
    http.expectOne(`${environment.apiUrl}/v1/gtfs/preview/feeds/90/routes/900/journey-patterns`)
      .flush({ data: {
        ...previewJourneyFixture().data, patterns: [], status: 'unavailable',
        reason: 'ready_feed_route_not_found',
      } });
    expect(result).toMatchObject({ data: { status: 'unavailable', patterns: [] } });
  });

  it('keeps operational unavailable distinct from a fallback preview', () => {
    let result: unknown;
    service.getOperational(7).subscribe((value) => result = value);
    http.expectOne(`${environment.apiUrl}/v1/lines/7/journey-patterns`).flush({ data: {
      ...operationalJourneyFixture().data, status: 'unavailable',
      reason: 'no_active_confirmed_pattern', patterns: [],
    } });
    expect(result).toMatchObject({ data: {
      status: 'unavailable', reason: 'no_active_confirmed_pattern', patterns: [],
    } });
    http.expectNone((request) => request.url.includes('/gtfs/preview/'));
  });

  it('rejects a different operational identity and invalid input IDs', () => {
    let failure: unknown;
    service.getOperational(8).subscribe({ error: (error: unknown) => failure = error });
    http.expectOne(`${environment.apiUrl}/v1/lines/8/journey-patterns`)
      .flush(operationalJourneyFixture());
    expect(failure).toBeInstanceOf(Error);
    for (const id of [0, -1, NaN]) {
      failure = undefined;
      service.getOperational(id).subscribe({ error: (error: unknown) => failure = error });
      expect(failure).toBeInstanceOf(Error);
    }
    http.expectNone(() => true);
  });

  it('blocks preview before HTTP when disabled locally or in production even with opt-in', () => {
    expect(production.production).toBe(true);
    expect(production.gtfsPreviewEnabled).toBe(false);
    for (const state of [
      { production: false, gtfsPreviewEnabled: false },
      { production: true, gtfsPreviewEnabled: true },
    ]) {
      Object.assign(config, state);
      let failure: unknown;
      service.getPreview(90, 900).subscribe({ error: (error: unknown) => failure = error });
      expect(failure).toBeInstanceOf(Error);
    }
    http.expectNone(() => true);
  });
});
