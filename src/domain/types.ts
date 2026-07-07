/**
 * Domain input/output types. Pure — no dependency on infra shapes (the
 * application layer adapts infra results into these). Field names carry
 * their unit so the m-vs-cm snow surprise can never be mixed up here.
 */

export interface DayWeather {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationSumMm: number;
  snowfallSumCm: number;
  snowDepthMaxM: number;
  windSpeedMaxKmh: number;
  cloudCoverMeanPct: number;
}

/** A day's marine values, or null when the location has no marine coverage. */
export interface MarineConditions {
  waveHeightMaxM: number | null;
  wavePeriodMaxS: number | null;
}

export interface ActivityScore {
  /** 0–100, integer. */
  score: number;
  /** false when the activity cannot be scored for this location/day. */
  applicable: boolean;
  /** Human-readable reasons that reference the actual weather values. */
  reasons: string[];
}
