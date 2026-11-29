import { lineCardMetrics } from './line-card-presentation';

describe('LineCard presentation boundaries', () => {
  it('omits absent and unverified fields instead of generating zero placeholders', () => {
    expect(lineCardMetrics(null)).toEqual([]);
    expect(lineCardMetrics({})).toEqual([]);
    expect(
      lineCardMetrics({
        nextArrival: { minutes: NaN, sourceLabel: 'fixture' },
        distance: { meters: 20, subject: 'vehicle', referenceLabel: '', sourceLabel: 'fixture' },
        time: { kind: 'estimated', iso: 'not-a-time', sourceLabel: 'fixture' },
        frequency: { minutes: 0, sourceLabel: 'fixture' },
      }),
    ).toEqual([]);
    expect(lineCardMetrics({ nextArrival: { minutes: 4, sourceLabel: '' } })).toEqual([]);
  });
  it('keeps the geographic subject, reference and source explicit', () => {
    const metrics = lineCardMetrics({
      distance: {
        meters: 120,
        subject: 'vehicle',
        referenceLabel: 'origem informada',
        sourceLabel: 'distância calculada na fixture',
      },
    });
    expect(metrics[0].label).toContain('ônibus');
    expect(metrics[0].label).toContain('origem informada');
    expect(metrics[0].value).toContain('120 m');
    expect(metrics[0].detail).toBe('origem informada');
    expect(metrics[0].source).toContain('fixture');
  });
});
