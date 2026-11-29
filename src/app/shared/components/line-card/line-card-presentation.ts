/** Presentation only: these optional values are not fields of BusLine or an HTTP DTO. */
export interface LineCardPresentation {
  nextArrival?: { minutes: number; sourceLabel: string };
  distance?: {
    meters: number;
    subject: 'vehicle' | 'stop';
    referenceLabel: string;
    sourceLabel: string;
  };
  time?: { kind: 'observed' | 'estimated'; iso: string; sourceLabel: string };
  frequency?: { minutes: number; sourceLabel: string };
}
export interface LineCardMetric {
  kind: 'arrival' | 'distance' | 'observed' | 'estimated' | 'frequency';
  label: string;
  value: string;
  source: string;
  detail?: string;
  iso?: string;
}
const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;
export function lineCardMetrics(data: LineCardPresentation | null): LineCardMetric[] {
  const result: LineCardMetric[] = [];
  if (!data) return result;
  const arrival = data.nextArrival;
  if (arrival?.sourceLabel.trim() && nonnegative(arrival.minutes))
    result.push({
      kind: 'arrival',
      label: 'Previsão de próxima chegada',
      value: `Prev. ${arrival.minutes} min`,
      source: arrival.sourceLabel,
    });
  const distance = data.distance;
  if (
    distance?.sourceLabel.trim() &&
    distance.referenceLabel.trim() &&
    nonnegative(distance.meters)
  )
    result.push({
      kind: 'distance',
      label: `Distância ${distance.subject === 'stop' ? 'da parada' : 'do ônibus'} a partir de ${distance.referenceLabel}`,
      value: `${distance.subject === 'stop' ? 'Parada' : 'Ônibus'}: ${distance.meters} m`,
      detail: distance.referenceLabel,
      source: `${distance.referenceLabel} · ${distance.sourceLabel}`,
    });
  const time = data.time;
  if (
    time?.sourceLabel.trim() &&
    /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(time.iso) &&
    Number.isFinite(Date.parse(time.iso))
  )
    result.push({
      kind: time.kind,
      label: time.kind === 'observed' ? 'Horário observado' : 'Horário previsto',
      value: `${time.kind === 'observed' ? 'Obs.' : 'Prev.'} ${new Date(time.iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
      source: time.sourceLabel,
      iso: time.iso,
    });
  const frequency = data.frequency;
  if (frequency?.sourceLabel.trim() && Number.isFinite(frequency.minutes) && frequency.minutes > 0)
    result.push({
      kind: 'frequency',
      label: 'Frequência informada',
      value: `Freq. ${frequency.minutes} min`,
      source: frequency.sourceLabel,
    });
  return result;
}
