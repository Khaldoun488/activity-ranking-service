import { scoreIndoor } from './indoor';
import { scoreOutdoor } from './outdoor';
import type { DayWeather } from './types';

const perfectSpringDay: DayWeather = {
  date: '2026-04-20',
  tempMaxC: 20,
  tempMinC: 11,
  precipitationSumMm: 0,
  snowfallSumCm: 0,
  snowDepthMaxM: 0,
  windSpeedMaxKmh: 8,
  cloudCoverMeanPct: 10,
};

const downpourDay: DayWeather = {
  ...perfectSpringDay,
  date: '2026-11-03',
  tempMaxC: 9,
  precipitationSumMm: 18,
  cloudCoverMeanPct: 95,
};

describe('scoreIndoor', () => {
  it('is always applicable', () => {
    expect(scoreIndoor(perfectSpringDay).applicable).toBe(true);
  });

  it('scores a downpour day highly (bad weather → museum day)', () => {
    const result = scoreIndoor(downpourDay);
    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(/museum|indoor/);
    expect(result.reasons.join(' ')).toMatch(/18\s?mm/);
  });

  it('leaves a perfect day at the floor, not near zero (museums are still fine)', () => {
    const result = scoreIndoor(perfectSpringDay);
    expect(result.score).toBeGreaterThanOrEqual(40);
    expect(result.score).toBeLessThanOrEqual(55);
    expect(result.reasons.join(' ').toLowerCase()).toMatch(
      /still worthwhile|worth/,
    );
  });

  it('never leaves outdoor and indoor simultaneously terrible', () => {
    const days: DayWeather[] = [
      perfectSpringDay,
      downpourDay,
      { ...perfectSpringDay, tempMaxC: 36 }, // heatwave
      { ...perfectSpringDay, tempMaxC: 1 }, // freezing
      { ...perfectSpringDay, cloudCoverMeanPct: 100 }, // grey
      { ...perfectSpringDay, precipitationSumMm: 5 }, // showery
    ];
    for (const day of days) {
      const outdoor = scoreOutdoor(day).score;
      const indoor = scoreIndoor(day).score;
      expect(Math.max(outdoor, indoor)).toBeGreaterThanOrEqual(45);
      expect(outdoor < 30 && indoor < 30).toBe(false);
    }
  });

  it('rises as the weather worsens (rainy indoor beats sunny indoor)', () => {
    expect(scoreIndoor(downpourDay).score).toBeGreaterThan(
      scoreIndoor(perfectSpringDay).score,
    );
  });

  it('does not get worse on a sunnier day (never below the floor)', () => {
    const sunnier = scoreIndoor({ ...perfectSpringDay, cloudCoverMeanPct: 0 });
    const cloudier = scoreIndoor({
      ...perfectSpringDay,
      cloudCoverMeanPct: 40,
    });
    expect(sunnier.score).toBeGreaterThanOrEqual(44);
    expect(sunnier.score).toBeLessThanOrEqual(cloudier.score);
  });
});
