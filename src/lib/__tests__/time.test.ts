import { computeEffectiveNow, dayNumber, DAY_MS, describeMultiplier, formatCountdown, multiplierForDayMinutes } from '../time';

describe('time machine', () => {
  const real = Date.parse('2026-12-15T10:00:00Z');

  it('returns real time when no machine is set', () => {
    expect(computeEffectiveNow({ multiplier: 1, realStart: null, base: null }, real)).toBe(real);
  });

  it('runs fast: 1 day = 2 minutes', () => {
    const m = multiplierForDayMinutes(2);
    expect(m).toBe(720);
    const s = { multiplier: m, realStart: '2026-12-15T10:00:00Z', base: '2026-12-15T10:00:00Z' };
    const twoMinLater = real + 2 * 60_000;
    expect(computeEffectiveNow(s, twoMinLater) - real).toBe(DAY_MS);
  });

  it('applies a jumped base', () => {
    const s = { multiplier: 1, realStart: '2026-12-15T10:00:00Z', base: '2027-01-14T10:00:00Z' };
    expect(computeEffectiveNow(s, real)).toBe(Date.parse('2027-01-14T10:00:00Z'));
  });

  it('computes circle day numbers', () => {
    const start = new Date('2026-12-01T00:00:00Z');
    expect(dayNumber(start, new Date('2026-12-01T05:00:00Z'))).toBe(1);
    expect(dayNumber(start, new Date('2026-12-02T00:00:01Z'))).toBe(2);
    expect(dayNumber(start, new Date('2026-12-30T12:00:00Z'))).toBe(30);
    expect(dayNumber(null)).toBe(0);
    expect(dayNumber(start, new Date('2026-11-30T00:00:00Z'))).toBe(0);
  });

  it('describes multipliers and countdowns', () => {
    expect(describeMultiplier(1)).toBe('Real time');
    expect(describeMultiplier(720)).toBe('1 day = 2 min');
    expect(formatCountdown(3 * DAY_MS + 4 * 3_600_000)).toBe('3d 04h 00m');
    expect(formatCountdown(65_000)).toBe('01m 05s');
  });
});
