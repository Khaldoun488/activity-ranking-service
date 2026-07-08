import { scoreOutdoor } from './outdoor';
import type { DayWeather } from './types';

const baseDay: DayWeather = {
  date: '2026-07-08',
  tempMaxC: 21,
  tempMinC: 14,
  precipitationSumMm: 0,
  snowfallSumCm: 0,
  snowDepthMaxM: 0,
  windSpeedMaxKmh: 10,
  cloudCoverMeanPct: 10,
};

describe('scoreOutdoor', () => {
  it('is always applicable (city weather is always available)', () => {
    expect(scoreOutdoor(baseDay).applicable).toBe(true);
  });

  it('scores a dry, mild, clear day near the top', () => {
    const result = scoreOutdoor(baseDay);
    expect(result.score).toBeGreaterThanOrEqual(95);
    expect(result.reasons.join(' ')).toMatch(/21\s?°C/);
    expect(result.reasons.join(' ')).toMatch(/10%\s?cloud/);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(/dry|clear/);
  });

  it('gates on heavy rain: a downpour scores near zero even at a comfortable temp and clear skies', () => {
    const result = scoreOutdoor({
      ...baseDay,
      precipitationSumMm: 15,
      tempMaxC: 22,
      cloudCoverMeanPct: 20,
    });
    expect(result.score).toBeLessThanOrEqual(5);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(/washout|rain/);
    expect(result.reasons.join(' ')).toMatch(/15\s?mm/);
  });

  it('does not zero out for light drizzle (graduated gate, not binary)', () => {
    const result = scoreOutdoor({ ...baseDay, precipitationSumMm: 2 });
    expect(result.score).toBeGreaterThan(70);
    expect(result.reasons.join(' ')).toMatch(/2\s?mm/);
  });

  it('treats temperature as a comfort band — too hot degrades', () => {
    const hot = scoreOutdoor({ ...baseDay, tempMaxC: 34 });
    expect(hot.score).toBeLessThan(scoreOutdoor(baseDay).score);
    expect(hot.reasons.join(' ')).toMatch(/34\s?°C/);
    expect(hot.reasons.join(' ').toLowerCase()).toMatch(/hot/);
  });

  it('treats temperature as a comfort band — too cold degrades', () => {
    const cold = scoreOutdoor({ ...baseDay, tempMaxC: 3 });
    expect(cold.score).toBeLessThan(scoreOutdoor(baseDay).score);
    expect(cold.reasons.join(' ')).toMatch(/3\s?°C/);
    expect(cold.reasons.join(' ').toLowerCase()).toMatch(/cold|chilly/);
  });

  it('penalises heavy cloud relative to clear skies', () => {
    const overcast = scoreOutdoor({ ...baseDay, cloudCoverMeanPct: 95 });
    expect(overcast.score).toBeLessThan(scoreOutdoor(baseDay).score);
    expect(overcast.reasons.join(' ')).toMatch(/95%\s?cloud/);
    expect(overcast.reasons.join(' ').toLowerCase()).toMatch(/overcast/);
  });
});
