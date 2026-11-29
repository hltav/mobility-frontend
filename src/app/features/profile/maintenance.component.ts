import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GtfsDiagnosticsService } from '../../core/services/gtfs-diagnostics.service';

@Component({
  selector: 'app-maintenance',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="profile-page" aria-labelledby="maintenance-title">
      <div class="profile-body">
        <a routerLink="/profile">← Voltar ao perfil</a>
        <h1 id="maintenance-title">Manutenção e desenvolvimento</h1>
        <div class="profile-settings">
          <label class="profile-menu-item">
            <input
              #diagnosticsToggle
              type="checkbox"
              role="switch"
              [checked]="diagnostics.enabled()"
              (change)="diagnostics.setEnabled(diagnosticsToggle.checked)"
            />
            Habilitar diagnóstico GTFS
          </label>
        </div>
      </div>
    </section>
  `,
  styleUrl: './profile.component.css',
})
export class MaintenanceComponent {
  readonly diagnostics = inject(GtfsDiagnosticsService);
}
