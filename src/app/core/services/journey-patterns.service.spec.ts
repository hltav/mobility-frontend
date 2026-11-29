import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { environment as production } from '../../../environments/environment.prod';
import {
  derivedLineJourneyPreviewFixture,
  lineJourneyPreviewFixture,
  operationalJourneyFixture,
  previewJourneyFixture,
} from '../../../testing/fixtures/journey-pattern.fixture';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { AuthService } from './auth.service';
import { JOURNEY_PREVIEW_CONFIG, JourneyPatternsService } from './journey-patterns.service';

describe('Journey patterns HTTP and local preview isolation', () => {
  const lineUrl = (id: number) => `${environment.apiUrl}/v1/lines/${id}/journey-patterns`;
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

  it('loads an original preview with a single authenticated request for the line', () => {
    const raw = lineJourneyPreviewFixture();
    const next = vi.fn();
    service.getLinePreview(14).subscribe({ next });
    const request = http.expectOne(`${lineUrl(14)}?preview=1`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer unit-test-token');
    request.flush(raw);
    expect(next).toHaveBeenCalledExactlyOnceWith(raw);
  });

  it('isolates concurrent requests by line and mode, preserving backend occurrences and codes', () => {
    const first = derivedLineJourneyPreviewFixture(13, 2609, 1, 4512, '3.1', 41);
    const second = derivedLineJourneyPreviewFixture(14, 35377, 2, 4513, '3.2', 40);
    const official = { data: {
      ...operationalJourneyFixture().data,
      line: first.data.line,
      patterns: [{ ...first.data.patterns[0], official: true, matching_status: 'confirmed', publication_status: 'active' }],
    } };
    const one = vi.fn();
    const two = vi.fn();
    const operational = vi.fn();
    service.getLinePreview(13).subscribe({ next: one });
    service.getLinePreview(14).subscribe({ next: two });
    service.getOperational(13).subscribe({ next: operational });

    http.expectOne(`${lineUrl(14)}?preview=1`).flush(second);
    http.expectOne(lineUrl(13)).flush(official);
    http.expectOne(`${lineUrl(13)}?preview=1`).flush(first);
    expect(one).toHaveBeenCalledExactlyOnceWith(first);
    expect(two).toHaveBeenCalledExactlyOnceWith(second);
    expect(operational).toHaveBeenCalledExactlyOnceWith(official);
  });

  it('accepts multiple confirmed patterns when Laravel prioritizes existing mappings', () => {
    const raw = operationalJourneyFixture();
    raw.data.patterns.push({ ...raw.data.patterns[0], pattern_id: 902, variant_id: 902 });
    const next = vi.fn();
    service.getLinePreview(7).subscribe({ next });
    http.expectOne(`${lineUrl(7)}?preview=1`).flush(raw);
    expect(next).toHaveBeenCalledExactlyOnceWith(raw);
  });

  it.each(['ambiguous_gtfs_derivation', 'ambiguous_gtfs_preview_candidate', 'no_gtfs_preview_candidate'])(
    'preserves %s with an empty result and no fallback request',
    (reason) => {
      const { data } = lineJourneyPreviewFixture();
      const raw = { data: { ...data, status: 'unavailable', reason, patterns: [] } };
      const next = vi.fn();
      service.getLinePreview(14).subscribe({ next });
      const request = http.expectOne(`${lineUrl(14)}?preview=1`);
      if (reason.startsWith('ambiguous')) request.flush(raw, { status: 409, statusText: 'Conflict' });
      else request.flush(raw);
      expect(next).toHaveBeenCalledExactlyOnceWith(raw);
      http.expectNone(() => true);
    },
  );

  it('rejects another line’s response and an experimental payload on the operational request', () => {
    const raw = lineJourneyPreviewFixture();
    const error = vi.fn();
    service.getLinePreview(13).subscribe({ error });
    http.expectOne(`${lineUrl(13)}?preview=1`).flush(raw);
    service.getOperational(14).subscribe({ error });
    http.expectOne(lineUrl(14)).flush(raw);
    expect(error).toHaveBeenCalledTimes(2);
  });

  it('checks known SPTrans identifiers without sending them as parameters', () => {
    const error = vi.fn();
    service.getLinePreview(14, { sptransId: 35377, direction: 1 }).subscribe({ error });
    http.expectOne(`${lineUrl(14)}?preview=1`).flush(lineJourneyPreviewFixture());
    service.getLinePreview(14, { sptransId: 2609, direction: 2 }).subscribe({ error });
    http.expectOne(`${lineUrl(14)}?preview=1`).flush(lineJourneyPreviewFixture());
    expect(error).toHaveBeenCalledTimes(2);
  });

  it.each([
    { parent_pattern_id: 4 },
    { source_feed_version_id: undefined },
    { variant_id: 9 },
    { official: true },
  ])('rejects incomplete or inconsistent derived metadata %o', (changes) => {
    const { data } = derivedLineJourneyPreviewFixture(14, 35377, 2, 4513, '3.2', 40);
    const error = vi.fn();
    service.getLinePreview(14).subscribe({ error });
    http.expectOne(`${lineUrl(14)}?preview=1`).flush({
      data: { ...data, patterns: [{ ...data.patterns[0], ...changes }] },
    });
    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects out-of-order occurrences instead of reordering them', () => {
    const { data } = lineJourneyPreviewFixture();
    const pattern = data.patterns[0];
    const error = vi.fn();
    service.getLinePreview(14).subscribe({ error });
    http.expectOne(`${lineUrl(14)}?preview=1`).flush({
      data: { ...data, patterns: [{ ...pattern, stops: [...pattern.stops].reverse() }] },
    });
    expect(error).toHaveBeenCalledOnce();
  });

  it('blocks preview before any request when disabled or in production', () => {
    const error = vi.fn();
    config.gtfsPreviewEnabled = false;
    service.getLinePreview(15).subscribe({ error });
    config.gtfsPreviewEnabled = true;
    config.production = true;
    service.getLinePreview(14).subscribe({ error });
    expect(error).toHaveBeenCalledTimes(2);
    http.expectNone(() => true);
    service.getOperational(7).subscribe();
    http.expectOne(lineUrl(7)).flush(operationalJourneyFixture());
  });

  it('uses only the internal operational ID and the existing Bearer interceptor', () => {
    let result: unknown;
    service.getOperational(7).subscribe((value) => result = value);
    const request = http.expectOne(`${environment.apiUrl}/v1/lines/7/journey-patterns`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer unit-test-token');
    expect(request.request.params.keys()).toEqual([]);
    request.flush(operationalJourneyFixture());
    expect(result).toMatchObject({ data: { line: { id: 7 }, status: 'available' } });
  });

  it.each([
    { id: 7, cl: 999, direction: 1, gtfsDirection: 0, patternId: 901 },
    { id: 8, cl: 1000, direction: 2, gtfsDirection: 1, patternId: 902 },
  ])('preserves line and stop occurrence identities for operational direction $direction', (entry) => {
    const fixture = operationalJourneyFixture();
    const line = {
      ...fixture.data.line,
      id: entry.id,
      sptrans_line_id: entry.cl,
      sptrans_direction: entry.direction,
    };
    let result: unknown;
    service.getOperational(entry.id).subscribe((value) => (result = value));
    http.expectOne(`${environment.apiUrl}/v1/lines/${entry.id}/journey-patterns`).flush({
      data: {
        ...fixture.data,
        line,
        patterns: fixture.data.patterns.map((pattern) => ({
          ...pattern,
          pattern_id: entry.patternId,
          variant_id: entry.patternId,
          gtfs_direction_id: entry.gtfsDirection,
        })),
      },
    });
    expect(result).toMatchObject({
      data: {
        status: 'available',
        line,
        patterns: [{
          feed_version_id: 90,
          pattern_id: entry.patternId,
          gtfs_direction_id: entry.gtfsDirection,
          official: true,
          stops: [
            { gtfs_stop_id: 'A', pattern_sequence: 0 },
            { gtfs_stop_id: 'B', pattern_sequence: 20 },
            { gtfs_stop_id: 'A', pattern_sequence: 35 },
          ],
        }],
      },
    });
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
