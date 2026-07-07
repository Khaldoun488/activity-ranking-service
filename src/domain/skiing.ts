import { SKIING } from './scoring-config';
import { ascending, clamp01, descending } from './scoring-math';
import type { ActivityScore, DayWeather } from './types';

/**
 * Score a day for skiing on the city's own weather (no nearest-resort search).
 *
 * Snow supply GATES the score (no snow → 0, whatever the temp/wind); given
 * snow, day quality splits into a base (60%), cold-enough temperature (25%)
 * and calm wind (15%). See scoring-config.ts for the reasoning. Always
 * applicable — city weather is always available; a poor day simply scores low
 * with reasons explaining why.
 */
export function scoreSkiing(day: DayWeather): ActivityScore {
  const snowfallSub = ascending(day.snowfallSumCm, 0, SKIING.SNOWFALL_IDEAL_CM);
  const depthSub = ascending(day.snowDepthMaxM, 0, SKIING.SNOW_DEPTH_IDEAL_M);
  const snowSupply =
    SKIING.SNOWFALL_BLEND * snowfallSub + SKIING.SNOW_DEPTH_BLEND * depthSub;

  const tempSub = descending(
    day.tempMaxC,
    SKIING.TEMP_IDEAL_MAX_C,
    SKIING.TEMP_UPPER_C,
  );
  const windSub = descending(
    day.windSpeedMaxKmh,
    SKIING.WIND_CALM_KMH,
    SKIING.WIND_STRONG_KMH,
  );
  const dayQuality =
    SKIING.BASE +
    SKIING.WEIGHT_TEMPERATURE * tempSub +
    SKIING.WEIGHT_WIND * windSub;

  const score = Math.round(clamp01(snowSupply * dayQuality) * 100);

  const reasons = [
    day.snowfallSumCm > 0
      ? `${day.snowfallSumCm}cm fresh snowfall`
      : 'No fresh snowfall',
    day.snowDepthMaxM > 0
      ? `${Math.round(day.snowDepthMaxM * 100)}cm standing base`
      : 'No base snow on the ground',
    day.tempMaxC <= SKIING.TEMP_IDEAL_MAX_C
      ? `${day.tempMaxC}°C — cold enough to hold snow`
      : day.tempMaxC >= SKIING.TEMP_UPPER_C
        ? `${day.tempMaxC}°C — too warm, snow won't last`
        : `${day.tempMaxC}°C — marginal for snow`,
    day.windSpeedMaxKmh >= SKIING.WIND_STRONG_KMH
      ? `Strong wind ${day.windSpeedMaxKmh}km/h — exposed runs likely closed`
      : `Wind ${day.windSpeedMaxKmh}km/h`,
  ];

  return { score, applicable: true, reasons };
}
