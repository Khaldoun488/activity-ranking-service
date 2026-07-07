import { fetchJson } from './http';
import type { DailyForecast, Forecast, ForecastResponse } from './types';

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

const DAILY_VARIABLES = [
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'snowfall_sum',
  'snow_depth_max',
  'wind_speed_10m_max',
  'cloud_cover_mean',
] as const;

/**
 * Fetch the 7-day daily forecast for a point, mapped into unit-suffixed
 * records. `timezone=auto` so day boundaries are local to the queried point.
 */
export async function fetchDailyForecast(
  latitude: number,
  longitude: number,
): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    daily: DAILY_VARIABLES.join(','),
    timezone: 'auto',
    forecast_days: '7',
  });

  const data = await fetchJson<ForecastResponse>(
    `${FORECAST_URL}?${params.toString()}`,
  );

  const d = data.daily;
  const days: DailyForecast[] = d.time.map((date, i) => ({
    date,
    tempMaxC: d.temperature_2m_max[i]!,
    tempMinC: d.temperature_2m_min[i]!,
    precipitationSumMm: d.precipitation_sum[i]!,
    snowfallSumCm: d.snowfall_sum[i]!,
    snowDepthMaxM: d.snow_depth_max[i]!,
    windSpeedMaxKmh: d.wind_speed_10m_max[i]!,
    cloudCoverMeanPct: d.cloud_cover_mean[i]!,
  }));

  return { latitude, longitude, timezone: data.timezone, days };
}
