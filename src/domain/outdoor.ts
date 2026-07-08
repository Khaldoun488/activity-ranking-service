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

/** The raw outdoor sub-signals, each 0–1. Shared with the indoor scorer. */
export interface OutdoorSignals {
  /** 1 dry → 0 washout. */
  dryness: number;
  /** 1 comfortable → 0 temperature extreme. */
  tempComfort: number;
  /** 1 clear → 0 overcast. */
  lowCloud: number;
}

export function outdoorSignals(day: DayWeather): OutdoorSignals {
  return {
    dryness: descending(
      day.precipitationSumMm,
      OUTDOOR.PRECIP_DRY_MAX_MM,
      OUTDOOR.PRECIP_WASHOUT_MM,
    ),
    tempComfort: temperatureComfort(day.tempMaxC),
    lowCloud: descending(
      day.cloudCoverMeanPct,
      OUTDOOR.CLOUD_CLEAR_PCT,
      OUTDOOR.CLOUD_OVERCAST_PCT,
    ),
  };
}

/**
 * Combined outdoor goodness in 0–1: rain GATES (multiplies) a comfort score
 * of base (45%) + temperature band (35%) + low cloud (20%). This is the
 * outdoor score / 100; the indoor scorer reuses it for outdoorBadness.
 */
export function outdoorGoodness(signals: OutdoorSignals): number {
  const dayComfort =
    OUTDOOR.BASE +
    OUTDOOR.WEIGHT_TEMPERATURE * signals.tempComfort +
    OUTDOOR.WEIGHT_CLOUD * signals.lowCloud;
  return clamp01(signals.dryness * dayComfort);
}

/**
 * Score a day for outdoor sightseeing. Rain gates the score (graduated):
 * a washout scores ~0 whatever the temperature or skies. Given a dry day,
 * comfort splits into a base (45%), temperature comfort band (35%) and low
 * cloud (20%). Always applicable — city weather is always available.
 */
export function scoreOutdoor(day: DayWeather): ActivityScore {
  const score = Math.round(outdoorGoodness(outdoorSignals(day)) * 100);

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
