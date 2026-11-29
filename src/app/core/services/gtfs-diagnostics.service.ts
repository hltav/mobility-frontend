import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { JOURNEY_PREVIEW_CONFIG } from './journey-patterns.service';

const preferenceKey = 'open-transit-gtfs-diagnostics';

@Injectable({ providedIn: 'root' })
export class GtfsDiagnosticsService {
  private readonly config = inject(JOURNEY_PREVIEW_CONFIG);
  private readonly document = inject(DOCUMENT);

  readonly available = !environment.production && !this.config.production && this.config.gtfsPreviewEnabled;
  private readonly preference = signal(this.readPreference());
  readonly enabled = this.preference.asReadonly();

  setEnabled(enabled: boolean) {
    if (!this.available) return;
    this.preference.set(enabled);
    try {
      const storage = this.document.defaultView?.localStorage;
      if (enabled) storage?.setItem(preferenceKey, 'true');
      else storage?.removeItem(preferenceKey);
    } catch {
      // Storage may be blocked. Keep the preference for this navigation session.
    }
  }

  private readPreference() {
    if (!this.available) return false;
    try {
      return this.document.defaultView?.localStorage.getItem(preferenceKey) === 'true';
    } catch {
      return false;
    }
  }
}
