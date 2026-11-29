import { Component, Input, OnChanges } from '@angular/core';
import { displayStopName, displayStopDistance } from './journey-stop-presentation';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { journeyVehicleSegment, upcomingJourneyDistances } from './journey-vehicle-progress';
import { VehicleStopProgress } from '../../core/schemas/stop-progress.schema';
import { stopProgressPresentation } from './line-stop-progress';
import { JourneyPattern } from '../../core/schemas/journey-pattern.schema';
import { emptyStopReference, StopGpsFix, updateStopReference } from './journey-stop-reference';

@Component({
  selector: 'app-journey-stops',
  standalone: true,
  imports: [IconComponent],
  styleUrl: './journey-stops.component.css',
  template: `@for (
    current of pattern ? [pattern] : [];
    track current.feed_version_id + ':' + current.pattern_id
  ) {
    <details class="journey-dropdown" open>
      <summary>
        <h2 id="gtfs-stops-title">
          Paradas do percurso
          <span class="journey-count"
            >{{ remainingCount }}
            {{
              hasRemainder
                ? remainingCount === 1
                  ? 'restante'
                  : 'restantes'
                : remainingCount === 1
                  ? 'parada'
                  : 'paradas'
            }}</span
          >
        </h2>
        <span class="chevron" aria-hidden="true">›</span>
      </summary>
      @if (!remaining.length) {
        <p class="journey-empty" role="status">Paradas indisponíveis neste percurso.</p>
      }
      <ol
        class="gtfs-pattern-stops journey-timeline"
        [class.has-projection]="vehicleMode && segment?.position != null"
        [attr.aria-label]="
          vehicleMode && segment?.position != null
            ? 'Paradas na sequência do percurso. Verde indica trechos anteriores na projeção, sem confirmação de passagem.'
            : 'Paradas na sequência do percurso'
        "
        tabindex="0"
      >
        @for (
          stop of remaining;
          track stop.pattern_sequence;
          let first = $first;
          let last = $last
        ) {
          <li
            [class.is-projected-before]="isBeforeProjection(stop)"
            [class.is-next]="vehicleMode && stop === candidateStop"
            [class.has-vehicle-segment]="
              vehicleMode && stop === previousProjectedStop && segment?.position != null
            "
            [class.is-first]="first"
            [class.is-last]="last"
          >
            <details class="stop-dropdown">
              <summary>
                <div class="journey-stop-content">
                  <h3 [attr.title]="stop.name">{{ stopName(stop.name) }}</h3>
                  @if (vehicleMode && stop === previousProjectedStop) {
                    <small>Parada anterior na projeção</small>
                  } @else if (!vehicleMode && first && referenceIndex !== null) {
                    <small>Perto de você</small>
                  }
                </div>
                @if (vehicleMode && distances.get(stop.pattern_sequence) != null) {
                  <small class="stop-distance">{{ distanceLabel(stop.pattern_sequence) }}</small>
                }
                <span class="chevron" aria-hidden="true">›</span>
              </summary>
              <p>Sem previsão</p>
            </details>
            @if (vehicleMode && stop === previousProjectedStop) {
              @if (segment; as projection) {
                @if (projection.position !== null) {
                  <div
                    class="vehicle-segment"
                    role="img"
                    [class.is-estimated]="projection.estimated"
                    [attr.aria-label]="
                      projection.estimated
                        ? 'Posição projetada estimada do ônibus'
                        : 'Posição projetada do ônibus'
                    "
                  >
                    <span
                      class="segment-fill"
                      [style.height.%]="projection.position * 100"
                      aria-hidden="true"
                    ></span>
                    <span
                      class="vehicle-projection"
                      [style.top.%]="projection.position * 100"
                      aria-hidden="true"
                      ><app-icon name="bus-side"
                    /></span>
                  </div>
                }
              }
            }
          </li>
        }
      </ol>
    </details>
  }`,
})
export class JourneyStopsComponent implements OnChanges {
  @Input() pattern: JourneyPattern | null = null;
  @Input() fix: StopGpsFix | null = null;
  @Input() vehicleMode = false;
  @Input() vehicleProgress: VehicleStopProgress | null = null;
  @Input() observationTime = Date.now();
  readonly stopName = displayStopName;
  get segment() {
    return journeyVehicleSegment(this.vehicleProgress, this.pattern, this.observationTime);
  }
  get previousProjectedStop() {
    const segment = this.segment;
    return segment ? this.pattern?.stops[segment.previousIndex] : null;
  }
  isBeforeProjection(stop: JourneyPattern['stops'][number]): boolean {
    const projection = this.vehicleMode ? this.segment : null;
    if (!projection || projection.position === null) return false;
    const index = this.pattern?.stops.indexOf(stop) ?? -1;
    return (
      index >= 0 &&
      (index < projection.previousIndex ||
        (index === projection.previousIndex && projection.position > 0))
    );
  }
  get distances() {
    return upcomingJourneyDistances(this.vehicleProgress, this.pattern, this.observationTime);
  }
  distanceLabel(sequence: number) {
    const meters = this.distances.get(sequence);
    return displayStopDistance(meters) ?? '';
  }
  get remainingCount() {
    return this.vehicleMode && this.vehicleView.confirmed && this.vehicleView.nextStopIndex !== null
      ? (this.pattern?.stops.length ?? 0) - this.vehicleView.nextStopIndex
      : this.remaining.length;
  }
  get vehicleView() {
    return stopProgressPresentation(this.vehicleProgress, this.pattern, this.observationTime);
  }
  get candidateStop() {
    const index = this.vehicleView.nextStopIndex;
    return index === null ? null : this.pattern?.stops[index];
  }
  get hasRemainder() {
    return this.vehicleMode
      ? this.vehicleView.confirmed && this.vehicleView.nextStopIndex !== null
      : this.referenceIndex !== null;
  }
  private previousPattern: JourneyPattern | null = null;
  private state = emptyStopReference();
  get referenceIndex() {
    return this.state.index;
  }
  get remaining() {
    const index = this.vehicleMode
      ? this.vehicleView.confirmed
        ? (this.segment?.previousIndex ?? this.vehicleView.nextStopIndex)
        : 0
      : this.referenceIndex;
    return this.pattern?.stops.slice(index ?? 0) ?? [];
  }
  ngOnChanges() {
    if (this.pattern !== this.previousPattern) {
      this.state = emptyStopReference();
      this.previousPattern = this.pattern;
    }
    this.state = updateStopReference(this.pattern?.stops ?? [], this.fix, this.state);
  }
}
