import { OUTDOOR } from './scoring-config';
import { ascending, clamp01, descending } from './scoring-math';
import type { ActivityScore, DayWeather } from './types';

/**
 * Temperature comfort: a BAND. 0 at/below TEMP_COLD_ZERO and at/above
 * TEMP_HOT_ZERO, 1 across the ideal window, linear ramps at both edges — so
 * too hot degrades just like too cold.
 */
function temperatureComfort(tempC: number): number {
  if (tempC <= OUTDOOR.TEMP_COLD_ZERO_C || tempC >= OUTDOOR.TEMP_HOT_ZERO_C) {
    return 0;
  }
  if (tempC < OUTDOOR.TEMP_IDEAL_MIN_C) {
    return ascending(tempC, OUTDOOR.TEMP_COLD_ZERO_C, OUTDOOR.TEMP_IDEAL_MIN_C);
  }
  if (tempC <= OUTDOOR.TEMP_IDEAL_MAX_C) return 1;
  return descending(tempC, OUTDOOR.TEMP_IDEAL_MAX_C, OUTDOOR.TEMP_HOT_ZERO_C);
}

/**
 * Score a day for outdoor sightseeing. Rain gates the score (graduated):
 * a washout scores ~0 whatever the temperature or skies. Given a dry day,
 * comfort splits into a base (45%), temperature comfort band (35%) and low
 * cloud (20%). Always applicable — city weather is always available.
 */
export function scoreOutdoor(day: DayWeather): ActivityScore {
  const dryness = descending(
    day.precipitationSumMm,
    OUTDOOR.PRECIP_DRY_MAX_MM,
    OUTDOOR.PRECIP_WASHOUT_MM,
  );
  const tempSub = temperatureComfort(day.tempMaxC);
  const cloudSub = descending(
    day.cloudCoverMeanPct,
    OUTDOOR.CLOUD_CLEAR_PCT,
    OUTDOOR.CLOUD_OVERCAST_PCT,
  );

  const dayComfort =
    OUTDOOR.BASE +
    OUTDOOR.WEIGHT_TEMPERATURE * tempSub +
    OUTDOOR.WEIGHT_CLOUD * cloudSub;

  const score = Math.round(clamp01(dryness * dayComfort) * 100);

  const reasons = [
    day.precipitationSumMm >= OUTDOOR.PRECIP_WASHOUT_MM
      ? `${day.precipitationSumMm}mm rain — washout`
      : day.precipitationSumMm > OUTDOOR.PRECIP_DRY_MAX_MM
        ? `${day.precipitationSumMm}mm rain`
        : 'Dry',
    day.tempMaxC >= OUTDOOR.TEMP_IDEAL_MIN_C &&
    day.tempMaxC <= OUTDOOR.TEMP_IDEAL_MAX_C
      ? `${day.tempMaxC}°C — comfortable`
      : day.tempMaxC > OUTDOOR.TEMP_IDEAL_MAX_C
        ? `${day.tempMaxC}°C — too hot`
        : `${day.tempMaxC}°C — cold`,
    day.cloudCoverMeanPct <= OUTDOOR.CLOUD_CLEAR_PCT
      ? `${day.cloudCoverMeanPct}% cloud — clear skies`
      : day.cloudCoverMeanPct >= OUTDOOR.CLOUD_OVERCAST_PCT
        ? `${day.cloudCoverMeanPct}% cloud — overcast`
        : `${day.cloudCoverMeanPct}% cloud`,
  ];

  return { score, applicable: true, reasons };
}
