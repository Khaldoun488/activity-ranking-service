import { fetchJson } from './http';
import type { MarineDay, MarineForecast, MarineResponse } from './types';

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';

const DAILY_VARIABLES = ['wave_height_max', 'wave_period_max'] as const;

/**
 * Fetch the 7-day marine forecast for a point.
 *
 * Open-Meteo returns HTTP 200 with every wave value null for locations with
 * no marine coverage (e.g. inland cities). We surface that as
 * `marineData: null` — never coerced to zeros, which would fake a dead-calm
 * sea and let the surfing scorer emit a bogus score.
 */
export async function fetchMarineForecast(
  latitude: number,
  longitude: number,
): Promise<MarineForecast> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    daily: DAILY_VARIABLES.join(','),
    timezone: 'auto',
    forecast_days: '7',
  });

  const data = await fetchJson<MarineResponse>(
    `${MARINE_URL}?${params.toString()}`,
  );

  const d = data.daily;
  const hasAnyWaveData = d.wave_height_max.some((v) => v !== null);

  const marineData: MarineDay[] | null = hasAnyWaveData
    ? d.time.map((date, i) => ({
        date,
        waveHeightMaxM: d.wave_height_max[i] ?? null,
        wavePeriodMaxS: d.wave_period_max[i] ?? null,
      }))
    : null;

  return { latitude, longitude, timezone: data.timezone, marineData };
}
