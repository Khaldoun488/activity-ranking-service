/**
 * Types for the Open-Meteo clients.
 *
 * Two tiers:
 *  - `*Response` types mirror the raw fixture/API shapes exactly (parallel
 *    arrays under `daily`, separate `daily_units`). Internal to this layer.
 *  - The returned domain-facing types carry the unit in every field name
 *    (e.g. `snowDepthMaxM` vs `snowfallSumCm`) so the units surprise found
 *    during the API probe can never be silently mixed up downstream.
 */

// --- Geocoding ---------------------------------------------------------------

export interface GeocodingResultRaw {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
  timezone: string;
}

export interface GeocodingResponse {
  results?: GeocodingResultRaw[];
}

export interface GeocodedLocation {
  id: number;
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface GeocodeResult {
  location: GeocodedLocation;
  /** How many candidates the geocoder returned — used to flag ambiguity. */
  matchCount: number;
}

// --- Forecast ----------------------------------------------------------------

export interface ForecastResponse {
  timezone: string;
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    snowfall_sum: number[];
    snow_depth_max: number[];
    wind_speed_10m_max: number[];
    cloud_cover_mean: number[];
  };
}

export interface DailyForecast {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationSumMm: number;
  snowfallSumCm: number;
  snowDepthMaxM: number;
  windSpeedMaxKmh: number;
  cloudCoverMeanPct: number;
}

export interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  days: DailyForecast[];
}

// --- Marine ------------------------------------------------------------------

export interface MarineResponse {
  timezone: string;
  daily: {
    time: string[];
    wave_height_max: (number | null)[];
    wave_period_max: (number | null)[];
  };
}

export interface MarineDay {
  date: string;
  waveHeightMaxM: number | null;
  wavePeriodMaxS: number | null;
}

export interface MarineForecast {
  latitude: number;
  longitude: number;
  timezone: string;
  /**
   * null when the location has no marine coverage at all (Open-Meteo returns
   * HTTP 200 with every wave value null for inland points). Never zeros.
   */
  marineData: MarineDay[] | null;
}
