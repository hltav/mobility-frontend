const metersFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

/** Display only: never used for GTFS identity or mutation. */
export function displayStopName(name: string): string {
  return name.replace(/\s+(?:B\/C|C\/B)\s*$/u, '');
}

export function displayStopDistance(meters: number | null | undefined): string | null {
  return meters != null && Number.isFinite(meters) && meters >= 0
    ? `${metersFormatter.format(Math.round(meters))} m`
    : null;
}
