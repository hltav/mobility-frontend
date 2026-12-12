import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { BusLinesService } from './bus-lines.service';

describe('Linhas e paradas pelo contrato HTTP existente', () => {
  let service: BusLinesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BusLinesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it.each(['direto', 'paginado'])(
    'normaliza catálogo %s e preserva filtros, paginação e IDs',
    (format) => {
      const received = vi.fn();
      service.getAll({ term: 'Linha de teste', per_page: 20 }).subscribe(received);
      const request = http.expectOne((req) => req.url === `${environment.apiUrl}/lines`);
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('term')).toBe('Linha de teste');
      expect(request.request.params.get('per_page')).toBe('20');
      const data = [
        {
          id: 7,
          sptrans_id: 9001,
          code: 'T-1',
          name: 'Linha de teste',
          origin: 'Origem de teste',
          destination: 'Destino de teste',
          circular: null,
        },
      ];
      request.flush({ data: format === 'paginado' ? { data, current_page: 1 } : data });
      expect(received).toHaveBeenCalledWith([
        expect.objectContaining({ id: 7, database_id: 7, sptrans_id: 9001, circular: null }),
      ]);
    },
  );

  it.each([{ data: [] }, { data: { data: [], current_page: 1 } }])(
    'aceita uma coleção de catálogo explicitamente vazia: %j',
    (payload) => {
      const next = vi.fn();
      service.getAll().subscribe(next);
      http.expectOne(`${environment.apiUrl}/lines`).flush(payload);
      expect(next).toHaveBeenCalledExactlyOnceWith([]);
    },
  );

  it.each([
    null,
    {},
    { data: null },
    { data: {} },
    { data: { data: null } },
    { data: { data: {} } },
  ])('rejeita envelope de catálogo inválido mesmo com HTTP 200: %j', (payload) => {
    const next = vi.fn();
    const error = vi.fn();
    service.getAll().subscribe({ next, error });
    http.expectOne(`${environment.apiUrl}/lines`).flush(payload, { status: 200, statusText: 'OK' });
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });

  it('preserva o destino esperado e a indicação de linha circular no detalhe', () => {
    const received = vi.fn();
    service.getById(17).subscribe(received);
    http.expectOne(`${environment.apiUrl}/lines/17`).flush({
      data: {
        line: {
          code: '1016-10',
          name: 'Linha de teste',
          origin: 'Origem',
          destination: 'Destino legado',
          expected_destination: 'Destino orientado',
          circular: true,
          sptrans_id: 831,
        },
        buses: [],
      },
    });
    expect(received).toHaveBeenCalledWith(
      expect.objectContaining({
        expected_destination: 'Destino orientado',
        circular: true,
        buses: [],
      }),
    );
  });

  it('usa o ID resolvido para o SL pedido, inclusive com zero paradas', () => {
    const received = vi.fn();
    service
      .resolveLineDirection({ id: 17, code: '1016-10', sptransId: 831 }, 2)
      .subscribe(received);
    const request = http.expectOne(`${environment.apiUrl}/lines/17/stops?direction=2`);
    expect(request.request.method).toBe('GET');
    request.flush({
      data: {
        status: 'legacy_unordered',
        line: { id: 17, code: '1016-10', direction: 2, resolved_line_id: 208, sptrans_id: 33599 },
        stops: [],
      },
    });
    expect(received).toHaveBeenCalledExactlyOnceWith(208);
  });

  it('resolves the opposite operational line of 1750 without consuming legacy stops', () => {
    const next = vi.fn();
    service
      .resolveLineDirection({ id: 1750, code: '6L01-10', sptransId: 33939 }, 1)
      .subscribe(next);
    http.expectOne(`${environment.apiUrl}/lines/1750/stops?direction=1`).flush({
      data: {
        status: 'legacy_unordered',
        official: false,
        ordered: false,
        line: { id: 1750, code: '6L01-10', direction: 1, resolved_line_id: 1749, sptrans_id: 1171 },
        stops: [],
      },
    });
    expect(next).toHaveBeenCalledExactlyOnceWith(1749);
  });

  it.each([
    { status: 'direction_unavailable', line: { resolved_line_id: null, sptrans_id: null } },
    { line: { id: 23 } },
    { line: { code: 'outro-código' } },
    { line: { direction: 1 } },
    { line: { resolved_line_id: 17 } },
    { line: { sptrans_id: 831 } },
  ])('rejeita a contraparte indisponível ou incompatível %o', (entry) => {
    const received = vi.fn();
    service
      .resolveLineDirection({ id: 17, code: '1016-10', sptransId: 831 }, 2)
      .subscribe(received);
    http.expectOne(`${environment.apiUrl}/lines/17/stops?direction=2`).flush({
      data: {
        status: 'legacy_unordered',
        ...entry,
        line: {
          id: 17,
          code: '1016-10',
          direction: 2,
          resolved_line_id: 208,
          sptrans_id: 33599,
          ...entry.line,
        },
        stops: [],
      },
    });
    expect(received).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('rejeita um ID resolvido malformado', () => {
    const error = vi.fn();
    service
      .resolveLineDirection({ id: 17, code: '1016-10', sptransId: 831 }, 2)
      .subscribe({ error });
    http.expectOne(`${environment.apiUrl}/lines/17/stops?direction=2`).flush({
      data: {
        status: 'legacy_unordered',
        line: { id: 17, code: '1016-10', direction: 2, resolved_line_id: -1, sptrans_id: 33599 },
      },
    });
    expect(error).toHaveBeenCalledOnce();
  });

  it('ordena paradas e descarta itens sem coordenadas ou fora dos limites geográficos', () => {
    const received = vi.fn();
    service.getStops(7, 2).subscribe(received);
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/lines/7/stops`);
    expect(request.request.params.get('direction')).toBe('2');
    request.flush({
      data: {
        stops: [
          { id: 2, name: 'Segunda', latitude: -23.56, longitude: -46.64, order: 2 },
          { id: 1, name: 'Primeira', lat: -23.55, lng: -46.63, order: 1 },
          { id: 3, name: 'Sem coordenadas' },
          { id: 4, name: 'Latitude inválida', lat: 91, lng: -46.63 },
        ],
      },
    });
    expect(received).toHaveBeenCalledWith([
      expect.objectContaining({ id: 1, lat: -23.55, lng: -46.63 }),
      expect.objectContaining({ id: 2, lat: -23.56, lng: -46.64 }),
    ]);
  });
});
