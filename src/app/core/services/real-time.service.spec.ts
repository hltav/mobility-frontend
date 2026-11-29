import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { RealtimeService } from './real-time.service';

describe('RealtimeService strict Home contract', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('accepts an explicit empty collection from the existing internal-line endpoint', () => {
    const next = vi.fn();
    TestBed.inject(RealtimeService).getBuses(7, { strict: true }).subscribe(next);
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/lines/7/buses`).flush({ data: [] });
    expect(next).toHaveBeenCalledWith([]);
  });

  it.each([
    { data: null },
    { data: {} },
    { data: [{ prefix: 'unit-invalid' }] },
    { data: [{ prefix: 'unit-invalid', lat: 95, lng: -46 }] },
  ])('rejects malformed responses instead of reporting an empty fleet: %j', (payload) => {
    const next = vi.fn();
    const error = vi.fn();
    TestBed.inject(RealtimeService).getBuses(7, { strict: true }).subscribe({ next, error });
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/lines/7/buses`).flush(payload);
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });
});
