import { INDOOR, OUTDOOR } from './scoring-config';
import { clamp01 } from './scoring-math';
import { outdoorGoodness, outdoorSignals } from './outdoor';
import type { ActivityScore, DayWeather } from './types';

/**
 * Indoor-framed reasons: describe why indoor is (or isn't especially)
 * appealing, citing the actual values — never "bad outdoor score".
 */
function indoorReasons(day: DayWeather): string[] {
  const reasons: string[] = [];

  if (day.precipitationSumMm >= OUTDOOR.PRECIP_WASHOUT_MM) {
    reasons.push(`Heavy rain (${day.precipitationSumMm}mm) — a museum day`);
  } else if (day.precipitationSumMm > OUTDOOR.PRECIP_DRY_MAX_MM) {
    reasons.push(`Showers (${day.precipitationSumMm}mm) — stay dry indoors`);
  }

  if (day.tempMaxC >= OUTDOOR.TEMP_HOT_ZERO_C) {
    reasons.push(`${day.tempMaxC}°C outside — cool galleries appeal`);
  } else if (day.tempMaxC <= OUTDOOR.TEMP_COLD_ZERO_C) {
    reasons.push(`${day.tempMaxC}°C outside — a warm indoor day`);
  }

  if (day.cloudCoverMeanPct >= OUTDOOR.CLOUD_OVERCAST_PCT) {
    reasons.push(`Overcast (${day.cloudCoverMeanPct}%) — no views to miss`);
  }

  if (reasons.length === 0) {
    reasons.push('Fine weather outside — indoor sights still worthwhile');
  }
  return reasons;
}

/**
 * Score a day for indoor sightseeing — the complement of outdoor, but NOT
 * 100 − outdoor. Museums don't get worse on a sunny day: indoor floors at
 * FLOOR and rises toward 100 as the weather worsens.
 *
 *   score = (FLOOR + (1 − FLOOR) × outdoorBadness) × 100
 *
 * outdoorBadness reuses the outdoor signals (rain, temperature extremes,
 * overcast) — no weather thresholds duplicated here. Always applicable.
 */
export function scoreIndoor(day: DayWeather): ActivityScore {
  const outdoorBadness = 1 - outdoorGoodness(outdoorSignals(day));
  const score = Math.round(
    clamp01(INDOOR.FLOOR + (1 - INDOOR.FLOOR) * outdoorBadness) * 100,
  );

  return { score, applicable: true, reasons: indoorReasons(day) };
}
