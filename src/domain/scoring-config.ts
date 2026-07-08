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

export const SURFING = {
  /**
   * Wave height GATES the score (like snow gates skiing): a flat sea can't be
   * surfed however clean the period or wind, so:
   *
   *   score = waveHeightFit(0–1) × dayQuality(0–1) × 100
   *
   * dayQuality, given a surfable wave: a base for having a wave (50%), plus
   * swell period (25%) and wind (25%). Sums to 1.0 — mirrors the 50/25/25
   * split from NOTES, with wave height promoted from addend to gate.
   */
  BASE: 0.5,
  WEIGHT_PERIOD: 0.25,
  WEIGHT_WIND: 0.25,

  /**
   * Wave height fit is a band, not "more is better". Below MIN the sea is
   * flat (not surfable); IDEAL_MIN..IDEAL_MAX is the sweet spot; above MAX it
   * is too big/dangerous for general surfing. Linear ramps at both edges.
   */
  WAVE_MIN_SURFABLE_M: 0.5, // under 0.5 m → flat, nothing to ride
  WAVE_IDEAL_MIN_M: 1.0, // clean, rideable
  WAVE_IDEAL_MAX_M: 2.5, // punchy but manageable
  WAVE_MAX_SURFABLE_M: 4.0, // over 4 m → too big/closing out for most

  /** Swell period: <5 s is messy windswell; ≥12 s is clean groundswell. */
  PERIOD_POOR_S: 5,
  PERIOD_GOOD_S: 12,

  /** Wind: ≤10 km/h glassy/clean; ≥40 km/h blown out and choppy. */
  WIND_CLEAN_KMH: 10,
  WIND_BLOWN_KMH: 40,
} as const;

export const OUTDOOR = {
  /**
   * Rain GATES the score (graduated, not binary): a downpour ruins outdoor
   * sightseeing whatever the temperature or clear spells, so precipitation
   * multiplies rather than adds — but light drizzle only dents it.
   *
   *   score = dryness(0–1) × dayComfort(0–1) × 100
   *
   * dayComfort, given a dry day: a base for being dry (45%, precip's weight
   * from NOTES lives here), plus temperature comfort (35%) and low cloud
   * (20%). Sums to 1.0 — so a dry but cold, grey day still floors at ~45.
   */
  BASE: 0.45,
  WEIGHT_TEMPERATURE: 0.35,
  WEIGHT_CLOUD: 0.2,

  /** Precipitation gate: ≤1 mm is effectively dry; ≥10 mm is a washout. */
  PRECIP_DRY_MAX_MM: 1,
  PRECIP_WASHOUT_MM: 10,

  /**
   * Temperature comfort is a BAND (too hot degrades like too cold): ideal
   * 15–25 °C; no comfort credit at/below 5 °C or at/above 35 °C.
   */
  TEMP_IDEAL_MIN_C: 15,
  TEMP_IDEAL_MAX_C: 25,
  TEMP_COLD_ZERO_C: 5,
  TEMP_HOT_ZERO_C: 35,

  /** Cloud: ≤20% clear/sunny; ≥90% grey overcast. */
  CLOUD_CLEAR_PCT: 20,
  CLOUD_OVERCAST_PCT: 90,
} as const;

export const INDOOR = {
  /**
   * Indoor is the complement of outdoor, but NOT 100 − outdoor: museums and
   * galleries don't get worse on a sunny day. An indoor day is never a bad
   * idea, just more or less compelling, so it floors at 45 and rises toward
   * 100 as the weather outside worsens:
   *
   *   score = (FLOOR + (1 − FLOOR) × outdoorBadness) × 100
   *
   * outdoorBadness = 1 − outdoorGoodness, reusing the outdoor signals (rain,
   * temperature extremes, overcast) — no weather constants duplicated here.
   */
  FLOOR: 0.45,
} as const;
