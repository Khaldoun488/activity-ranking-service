import { SURFING } from './scoring-config';
import { ascending, clamp01, descending } from './scoring-math';
import type { ActivityScore, DayWeather, MarineConditions } from './types';

const NOT_APPLICABLE: ActivityScore = {
  score: 0,
  applicable: false,
  reasons: ['No marine data for this location — inland or no coastal coverage'],
};

/**
 * Wave-height fit: a band, not "more is better". 0 below MIN_SURFABLE (flat)
 * and above MAX_SURFABLE (too big), 1 across the ideal window, linear at both
 * edges. Doubles as the gate — a flat sea yields 0 whatever else is going on.
 */
function waveHeightFit(heightM: number): number {
  if (heightM <= SURFING.WAVE_MIN_SURFABLE_M) return 0;
  if (heightM >= SURFING.WAVE_MAX_SURFABLE_M) return 0;
  if (heightM < SURFING.WAVE_IDEAL_MIN_M) {
    return ascending(
      heightM,
      SURFING.WAVE_MIN_SURFABLE_M,
      SURFING.WAVE_IDEAL_MIN_M,
    );
  }
  if (heightM <= SURFING.WAVE_IDEAL_MAX_M) return 1;
  return descending(
    heightM,
    SURFING.WAVE_IDEAL_MAX_M,
    SURFING.WAVE_MAX_SURFABLE_M,
  );
}

/**
 * Score a day for surfing. Requires marine data: if the location has none
 * (inland or no coastal coverage), returns applicable: false with a reason —
 * never a fabricated score. Wave height GATES the score; given a surfable
 * wave, quality splits into a base (50%), swell period (25%) and wind (25%).
 */
export function scoreSurfing(
  day: DayWeather,
  marine: MarineConditions | null,
): ActivityScore {
  if (!marine || marine.waveHeightMaxM === null) {
    return NOT_APPLICABLE;
  }

  const heightM = marine.waveHeightMaxM;
  const periodS = marine.wavePeriodMaxS ?? 0;
  const heightFit = waveHeightFit(heightM);

  const periodSub = ascending(
    periodS,
    SURFING.PERIOD_POOR_S,
    SURFING.PERIOD_GOOD_S,
  );
  const windSub = descending(
    day.windSpeedMaxKmh,
    SURFING.WIND_CLEAN_KMH,
    SURFING.WIND_BLOWN_KMH,
  );
  const dayQuality =
    SURFING.BASE +
    SURFING.WEIGHT_PERIOD * periodSub +
    SURFING.WEIGHT_WIND * windSub;

  const score = Math.round(clamp01(heightFit * dayQuality) * 100);

  const reasons: string[] = [];
  if (heightM <= SURFING.WAVE_MIN_SURFABLE_M) {
    reasons.push(`${heightM}m swell — flat, too small to surf`);
  } else if (heightM >= SURFING.WAVE_MAX_SURFABLE_M) {
    reasons.push(`${heightM}m swell — too big/dangerous for most surfers`);
  } else {
    reasons.push(`${heightM}m swell`);
  }
  reasons.push(
    periodS >= SURFING.PERIOD_GOOD_S
      ? `${periodS}s period — clean groundswell`
      : periodS <= SURFING.PERIOD_POOR_S
        ? `${periodS}s period — short, messy windswell`
        : `${periodS}s period`,
  );
  reasons.push(
    day.windSpeedMaxKmh >= SURFING.WIND_BLOWN_KMH
      ? `Wind ${day.windSpeedMaxKmh}km/h — blown out`
      : day.windSpeedMaxKmh <= SURFING.WIND_CLEAN_KMH
        ? `Wind ${day.windSpeedMaxKmh}km/h — clean/glassy`
        : `Wind ${day.windSpeedMaxKmh}km/h`,
  );

  return { score, applicable: true, reasons };
}
