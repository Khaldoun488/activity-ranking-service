/**
 * Scoring weights and thresholds — the single place to tune the model.
 * Every value is an OPINIONATED assumption for a take-home; documented inline
 * with the reasoning. Names carry units so nothing is ambiguous.
 *
 * Each activity's weights sum to 1.0. Thresholds define the linear ramp for
 * each factor's 0–1 sub-score (see scoring-math.ts).
 */

export const SKIING = {
  /**
   * Snow supply is a GATE, not just an addend. No snow → no skiing, whatever
   * the temperature or wind. So the final score is:
   *
   *   score = snowSupply(0–1) × dayQuality(0–1) × 100
   *
   * This avoids a warm, snowless day scoring points purely for being calm.
   *
   * snowSupply blends fresh snowfall and standing depth. City-level
   * assumption: we score the city's own weather, not a resort, and a city
   * rarely holds a deep base — so FRESH snowfall is the stronger signal and
   * counts 2x standing depth. A day with fresh snowfall but zero recorded
   * snow_depth still scores well.
   */
  SNOWFALL_BLEND: 2 / 3,
  SNOW_DEPTH_BLEND: 1 / 3,

  /**
   * dayQuality, given snow is present: a base for simply having snow (60%),
   * plus cold-enough temperature (25%) and calm wind (15%). Sums to 1.0.
   */
  BASE: 0.6,
  WEIGHT_TEMPERATURE: 0.25,
  WEIGHT_WIND: 0.15,

  /** Fresh snowfall: 0 cm → no credit; full credit at/above 10 cm. */
  SNOWFALL_IDEAL_CM: 10,
  /** Standing base: 0 m → no credit; full credit at/above 0.30 m (30 cm). */
  SNOW_DEPTH_IDEAL_M: 0.3,
  /** Temperature: fully cold-enough at/below 0 °C; no credit at/above +10 °C. */
  TEMP_IDEAL_MAX_C: 0,
  TEMP_UPPER_C: 10,
  /** Wind: calm at/below 20 km/h; no credit at/above 60 km/h. */
  WIND_CALM_KMH: 20,
  WIND_STRONG_KMH: 60,
} as const;
