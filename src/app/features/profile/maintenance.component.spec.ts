import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthService } from '../../core/services/auth.service';
import { GtfsDiagnosticsService } from '../../core/services/gtfs-diagnostics.service';
import { JOURNEY_PREVIEW_CONFIG } from '../../core/services/journey-patterns.service';
import { MaintenanceComponent } from './maintenance.component';

describe('GTFS maintenance', () => {
  const key = 'open-transit-gtfs-diagnostics';
  beforeEach(() => localStorage.removeItem(key));
  afterEach(() => localStorage.removeItem(key));

  it('opens the authenticated development route and saves the global toggle', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthService, useValue: { isAuthenticated: () => true } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/profile/maintenance', MaintenanceComponent);
    const toggle = harness.routeNativeElement?.querySelector<HTMLInputElement>('[role="switch"]');
    expect(toggle?.checked).toBe(false);
    expect(page.diagnostics.enabled()).toBe(false);

    toggle?.click();
    expect(page.diagnostics.enabled()).toBe(true);
    expect(localStorage.getItem(key)).toBe('true');
    const reloadedPage = await harness.navigateByUrl('/profile/maintenance', MaintenanceComponent);
    expect(reloadedPage.diagnostics.enabled()).toBe(true);

    toggle?.click();
    expect(page.diagnostics.enabled()).toBe(false);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it.each([
    { production: false, gtfsPreviewEnabled: true, expected: true },
    { production: true, gtfsPreviewEnabled: true, expected: false },
    { production: false, gtfsPreviewEnabled: false, expected: false },
  ])('reads the persisted preference only when the environment permits it', (config) => {
    localStorage.setItem(key, 'true');
    TestBed.configureTestingModule({
      providers: [{ provide: JOURNEY_PREVIEW_CONFIG, useValue: config }],
    });
    const diagnostics = TestBed.inject(GtfsDiagnosticsService);
    expect(diagnostics.available).toBe(config.expected);
    expect(diagnostics.enabled()).toBe(config.expected);
    if (!config.expected) {
      diagnostics.setEnabled(true);
      expect(diagnostics.enabled()).toBe(false);
    }
  });
});
