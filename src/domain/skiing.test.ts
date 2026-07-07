import { scoreSkiing } from './skiing';
import type { DayWeather } from './types';

// Base = a mild, snowless day. Each test overrides only what it exercises.
const baseDay: DayWeather = {
  date: '2026-01-15',
  tempMaxC: 2,
  tempMinC: -3,
  precipitationSumMm: 0,
  snowfallSumCm: 0,
  snowDepthMaxM: 0,
  windSpeedMaxKmh: 10,
  cloudCoverMeanPct: 50,
};

describe('scoreSkiing', () => {
  it('is always applicable (city weather is always available)', () => {
    expect(scoreSkiing(baseDay).applicable).toBe(true);
  });

  it('scores a fresh-powder, cold, calm day highly', () => {
    const result = scoreSkiing({
      ...baseDay,
      snowfallSumCm: 15,
      snowDepthMaxM: 0.4,
      tempMaxC: -4,
      windSpeedMaxKmh: 8,
    });
    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.applicable).toBe(true);
    // Reasons reference the real values.
    expect(result.reasons.join(' ')).toMatch(/15\s?cm/);
    expect(result.reasons.join(' ')).toMatch(/-4\s?°C/);
  });

  it('gives a warm, snowless summer day a near-zero score', () => {
    const result = scoreSkiing({
      ...baseDay,
      tempMaxC: 31,
      snowfallSumCm: 0,
      snowDepthMaxM: 0,
    });
    expect(result.score).toBeLessThanOrEqual(5);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(/no fresh snow/);
    expect(result.reasons.join(' ')).toMatch(/31\s?°C/);
  });

  it('rewards fresh snowfall even when standing depth is zero (city-level assumption)', () => {
    const freshOnly = scoreSkiing({
      ...baseDay,
      snowfallSumCm: 8,
      snowDepthMaxM: 0,
      tempMaxC: -1,
      windSpeedMaxKmh: 10,
    });
    const noSnow = scoreSkiing({
      ...baseDay,
      snowfallSumCm: 0,
      snowDepthMaxM: 0,
      tempMaxC: -1,
      windSpeedMaxKmh: 10,
    });
    // Fresh snowfall alone should still make for a solid day...
    expect(freshOnly.score).toBeGreaterThanOrEqual(50);
    // ...and clearly beat the same day with no snowfall at all.
    expect(freshOnly.score).toBeGreaterThan(noSnow.score + 25);
    expect(freshOnly.reasons.join(' ')).toMatch(/8\s?cm/);
    expect(freshOnly.reasons.join(' ').toLowerCase()).toMatch(
      /no (standing|base) snow|no base/,
    );
  });

  it('penalises strong wind relative to a calm day', () => {
    const powder = {
      ...baseDay,
      snowfallSumCm: 15,
      snowDepthMaxM: 0.4,
      tempMaxC: -4,
    };
    const calm = scoreSkiing({ ...powder, windSpeedMaxKmh: 8 });
    const gale = scoreSkiing({ ...powder, windSpeedMaxKmh: 65 });
    expect(gale.score).toBeLessThan(calm.score);
    expect(gale.reasons.join(' ')).toMatch(/65\s?km\/h/);
  });
});
