import { displayStopDistance, displayStopName } from '../journey-stop-presentation';

describe('Stop display formatting', () => {
  it.each([
    ['Sciplao B/C', 'Sciplao'],
    ['Vespasiano C/B', 'Vespasiano'],
    ['Antartica B/C  ', 'Antartica'],
    ['Rua B/C Central', 'Rua B/C Central'],
    ['ABC/B', 'ABC/B'],
    ['Terminal', 'Terminal'],
  ])('formats only the final direction suffix in %s', (name, expected) => {
    expect(displayStopName(name)).toBe(expected);
  });
  it.each([
    [236, '236 m'],
    [614, '614 m'],
    [1146.8, '1.147 m'],
    [3200, '3.200 m'],
    [0, '0 m'],
  ])('formats real metres %s', (meters, expected) => {
    expect(displayStopDistance(Number(meters))).toBe(expected);
  });
  it('omits unknown and invalid distances', () => {
    for (const value of [null, undefined, NaN, Infinity, -1])
      expect(displayStopDistance(value)).toBeNull();
  });
});
