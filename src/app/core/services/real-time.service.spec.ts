import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { InvalidPositionsEnvelopeError, RealtimeService } from './real-time.service';

describe('RealtimeService positions contract', () => {
  const url = `${environment.apiUrl}/lines/7/buses`;
  const vehicle = { prefix: 'unit-bus', latitude: '-23.55', longitude: '-46.63' };
  let service: RealtimeService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RealtimeService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it.each([
    { description: 'enveloped', payload: { data: [vehicle, { prefix: 'unit-invalid' }] } },
    { description: 'direct', payload: [vehicle, { prefix: 'unit-invalid' }] },
  ])(
    'normalizes valid vehicles in a $description list and discards invalid items',
    ({ payload }) => {
      const next = vi.fn();
      service.getBuses(7).subscribe(next);
      http.expectOne(url).flush(payload);
      expect(next).toHaveBeenCalledExactlyOnceWith([
        { prefix: 'unit-bus', lat: -23.55, lng: -46.63, accessible: false, status: 'moving' },
      ]);
    },
  );

  it.each([
    { payload: { data: [] }, options: undefined },
    { payload: [], options: undefined },
    { payload: { data: [] }, options: { strict: true } },
  ])('accepts an explicit empty collection: %j', ({ payload, options }) => {
    const next = vi.fn();
    service.getBuses(7, options).subscribe(next);
    http.expectOne(url).flush(payload);
    expect(next).toHaveBeenCalledExactlyOnceWith([]);
  });

  it.each([null, {}, { data: null }, { data: {} }, { data: 'invalid' }])(
    'propagates a malformed envelope even with HTTP 200: %j',
    (payload) => {
      const next = vi.fn();
      const error = vi.fn();
      service.getBuses(7).subscribe({ next, error });
      http.expectOne(url).flush(payload, { status: 200, statusText: 'OK' });
      expect(next).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledExactlyOnceWith(expect.any(InvalidPositionsEnvelopeError));
    },
  );

  it.each([
    { data: null },
    { data: {} },
    { data: [{ prefix: 'unit-invalid' }] },
    { data: [{ prefix: 'unit-invalid', lat: 95, lng: -46 }] },
  ])('rejects malformed responses in strict mode: %j', (payload) => {
    const next = vi.fn();
    const error = vi.fn();
    service.getBuses(7, { strict: true }).subscribe({ next, error });
    http.expectOne(url).flush(payload);
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });
});
