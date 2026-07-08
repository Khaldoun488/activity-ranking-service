import { scoreSurfing } from './surfing';
import type { DayWeather, MarineConditions } from './types';

// Wind for surfing comes from the land forecast; waves from marine data.
const baseDay: DayWeather = {
  date: '2026-07-07',
  tempMaxC: 22,
  tempMinC: 16,
  precipitationSumMm: 0,
  snowfallSumCm: 0,
  snowDepthMaxM: 0,
  windSpeedMaxKmh: 12,
  cloudCoverMeanPct: 30,
};

describe('scoreSurfing', () => {
  it('is not applicable when marineData is null (inland / no coastal coverage)', () => {
    const result = scoreSurfing(baseDay, null);
    expect(result).toEqual({
      score: 0,
      applicable: false,
      reasons: [
        'No marine data for this location — inland or no coastal coverage',
      ],
    });
  });

  it('scores the Biarritz fixture day (0.64 m, 7.55 s) as modest but surfable', () => {
    const marine: MarineConditions = {
      waveHeightMaxM: 0.64,
      wavePeriodMaxS: 7.55,
    };
    const result = scoreSurfing({ ...baseDay, windSpeedMaxKmh: 15 }, marine);

    expect(result.applicable).toBe(true);
    // Small summer waves at Biarritz — rideable but nothing special.
    expect(result.score).toBeGreaterThan(10);
    expect(result.score).toBeLessThan(50);
    expect(result.reasons.join(' ')).toMatch(/0\.64\s?m/);
    expect(result.reasons.join(' ')).toMatch(/7\.55\s?s/);
  });

  it('scores a clean head-high day highly', () => {
    const marine: MarineConditions = {
      waveHeightMaxM: 1.8,
      wavePeriodMaxS: 13,
    };
    const result = scoreSurfing({ ...baseDay, windSpeedMaxKmh: 6 }, marine);
    expect(result.applicable).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.reasons.join(' ')).toMatch(/1\.8\s?m/);
  });

  it('gates on wave height: a flat sea scores 0 even with clean period and wind', () => {
    const marine: MarineConditions = {
      waveHeightMaxM: 0.1,
      wavePeriodMaxS: 14,
    };
    const result = scoreSurfing({ ...baseDay, windSpeedMaxKmh: 4 }, marine);
    expect(result.applicable).toBe(true);
    expect(result.score).toBe(0);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(/flat|too small/);
  });

  it('penalises waves that are too big to surf', () => {
    const marine: MarineConditions = { waveHeightMaxM: 6, wavePeriodMaxS: 13 };
    const result = scoreSurfing({ ...baseDay, windSpeedMaxKmh: 6 }, marine);
    expect(result.score).toBeLessThan(30);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(/too big|dangerous/);
  });

  it('penalises strong onshore wind relative to a glassy day', () => {
    const marine: MarineConditions = {
      waveHeightMaxM: 1.8,
      wavePeriodMaxS: 13,
    };
    const glassy = scoreSurfing({ ...baseDay, windSpeedMaxKmh: 5 }, marine);
    const blown = scoreSurfing({ ...baseDay, windSpeedMaxKmh: 45 }, marine);
    expect(blown.score).toBeLessThan(glassy.score);
    expect(blown.reasons.join(' ')).toMatch(/45\s?km\/h/);
  });

  it('is not applicable when the day has a null wave height', () => {
    const marine: MarineConditions = {
      waveHeightMaxM: null,
      wavePeriodMaxS: null,
    };
    expect(scoreSurfing(baseDay, marine).applicable).toBe(false);
  });
});
