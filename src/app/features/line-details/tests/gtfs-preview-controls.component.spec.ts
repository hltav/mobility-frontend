import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import {
  PreviewJourneyPatternsResponse,
  PreviewJourneyPatternsResponseSchema,
} from '../../../core/schemas/journey-pattern.schema';
import {
  JourneyPatternsService,
  JOURNEY_PREVIEW_CONFIG,
} from '../../../core/services/journey-patterns.service';
import { referenceJourneyFixture } from '../../../../testing/fixtures/journey-pattern.fixture';
import { GtfsPreviewControlsComponent } from '../gtfs-preview-controls.component';

describe('Explicit local GTFS controls', () => {
  const api = { getPreview: vi.fn() };
  const config = { production: false, gtfsPreviewEnabled: true };
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(config, { production: false, gtfsPreviewEnabled: true });
    api.getPreview.mockReturnValue(
      of(PreviewJourneyPatternsResponseSchema.parse(referenceJourneyFixture())),
    );
    TestBed.configureTestingModule({
      imports: [GtfsPreviewControlsComponent],
      providers: [
        { provide: JourneyPatternsService, useValue: api },
        { provide: JOURNEY_PREVIEW_CONFIG, useValue: config },
      ],
    });
  });
  function render() {
    const fixture = TestBed.createComponent(GtfsPreviewControlsComponent);
    fixture.detectChanges();
    fixture.componentInstance.feedId.set(1);
    fixture.componentInstance.routeId.set(971);
    return fixture;
  }
  it('queries only on explicit action and selects received patterns with reference counts', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    expect(api.getPreview).not.toHaveBeenCalled();
    component.load();
    expect(api.getPreview).toHaveBeenCalledWith(1, 971);
    expect(component.selection.selectedPattern()).toBeNull();
    component.select(901);
    expect(component.selection.selectedPattern()?.stops).toHaveLength(19);
    expect(component.selection.selectedPattern()?.geometry?.coordinates).toHaveLength(170);
    component.select(902);
    expect(component.selection.selectedPattern()?.stops).toHaveLength(17);
    expect(component.selection.selectedPattern()?.geometry?.coordinates).toHaveLength(197);
    expect(component.selection.selectedPattern()?.gtfs_direction_id).toBe(1);
  });
  it('cancels the old response and resets shapes/stops on reload or exit', () => {
    const old = new Subject<PreviewJourneyPatternsResponse>();
    api.getPreview.mockReturnValueOnce(old);
    const component = render().componentInstance;
    component.load();
    expect(old.observed).toBe(true);
    component.load();
    component.select(902);
    expect(old.observed).toBe(false);
    old.next(PreviewJourneyPatternsResponseSchema.parse(referenceJourneyFixture()));
    expect(component.selection.selectedPattern()?.pattern_id).toBe(902);
    component.close();
    expect(component.selection.patterns()).toEqual([]);
  });
  it.each([401, 403, 404, 500])('reports HTTP %s without a geometry fallback', (status) => {
    api.getPreview.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    const component = render().componentInstance;
    component.load();
    expect(component.message()).toContain(`HTTP ${status}`);
    expect(component.selection.selectedPattern()).toBeNull();
    expect(component.loading()).toBe(false);
  });
  it('distinguishes unavailable from contract error', () => {
    const component = render().componentInstance;
    const raw = referenceJourneyFixture();
    api.getPreview.mockReturnValueOnce(
      of(
        PreviewJourneyPatternsResponseSchema.parse({
          data: {
            ...raw.data,
            status: 'unavailable',
            reason: 'ready_feed_route_not_found',
            patterns: [],
          },
        }),
      ),
    );
    component.load();
    expect(component.message()).toContain('indisponível');
    api.getPreview.mockReturnValueOnce(throwError(() => new Error('schema')));
    component.load();
    expect(component.message()).toContain('Contrato GTFS inválido');
  });
  it.each([
    { production: false, gtfsPreviewEnabled: false },
    { production: true, gtfsPreviewEnabled: true },
  ])('hides and blocks controls with $production/$gtfsPreviewEnabled', (state) => {
    Object.assign(config, state);
    const fixture = render();
    fixture.componentInstance.load();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(api.getPreview).not.toHaveBeenCalled();
  });
});
