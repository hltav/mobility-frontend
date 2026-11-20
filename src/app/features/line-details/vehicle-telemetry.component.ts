import { Component, input, output } from '@angular/core';
import { RealTimeBus } from '../../core/schemas/real-timeBus.schema';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { StopProgressPresentation } from './line-stop-progress';

@Component({
  selector: 'app-vehicle-telemetry',
  standalone: true,
  imports: [IconComponent],
  styleUrl: './vehicle-telemetry.component.css',
  host: { role: 'status', 'aria-live': 'polite' },
  template: `<div class="telemetry-card">
    <div class="telemetry-copy">
      <div class="telemetry-heading">
        <strong>Prefixo {{ bus().prefix }}</strong
        ><span>{{ movement() }}</span>
      </div>
      <p class="telemetry-next">{{ progress().label }}</p>
      @if (observation(); as label) {
        <time [attr.datetime]="bus().observed_at" [attr.title]="bus().observed_at"
          >Observado {{ label }}</time
        >
      }
      @if (progress().direction) {
        <p>{{ progress().direction }}</p>
      }
      @if (progress().confidence) {
        <p>{{ progress().confidence }}</p>
      }
      @if (loading()) {
        <p role="status">Atualizando percurso…</p>
      }
      @if (error() !== null) {
        <p role="status">
          {{
            error() === 401 || error() === 403
              ? 'Sem autorização para consultar o progresso.'
              : 'Progresso indisponível no momento.'
          }}
        </p>
      }
    </div>
    <div class="telemetry-metrics">
      <strong aria-label="Previsão de chegada indisponível" title="Previsão de chegada indisponível"
        >— min</strong
      >
      @if (distance(); as value) {
        <span
          class="telemetry-distance"
          [attr.aria-label]="
            (progress().confirmed ? 'Distância: ' : 'Distância estimada: ') + value
          "
          >{{ value }}</span
        >
      }
    </div>
    <button
      class="clear-bus-selection"
      type="button"
      aria-label="Encerrar seleção do ônibus"
      (click)="cleared.emit()"
    >
      <app-icon name="close" />
    </button>
  </div>`,
})
export class VehicleTelemetryComponent {
  readonly bus = input.required<RealTimeBus>();
  readonly movement = input.required<string>();
  readonly progress = input.required<StopProgressPresentation>();
  readonly observation = input<string | null>(null);
  readonly distance = input<string | null>(null);
  readonly error = input<number | 'contract' | null>(null);
  readonly loading = input(false);
  readonly cleared = output<void>();
}
