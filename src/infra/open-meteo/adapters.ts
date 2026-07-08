/**
 * Adapters that implement the application's client ports using the Open-Meteo
 * functions. This is where infra depends on application (pointing inward), and
 * where infra-specific concerns (NotFoundError) are translated to the port
 * contract (geocode → null on no match).
 */
import type {
  DailyForecastResult,
  ForecastClient,
  GeocodingClient,
  MarineClient,
  MarineForecastResult,
  ResolvedLocation,
} from '../../application/ports';
import { NotFoundError } from './errors';
import { geocodeCity } from './geocoding';
import { fetchDailyForecast } from './forecast';
import { fetchMarineForecast } from './marine';

export const geocodingClient: GeocodingClient = {
  async geocode(city: string): Promise<ResolvedLocation | null> {
    try {
      const { location, matchCount } = await geocodeCity(city);
      return {
        id: location.id,
        name: location.name,
        country: location.country ?? null,
        latitude: location.latitude,
        longitude: location.longitude,
        timezone: location.timezone,
        matchCount,
      };
    } catch (err) {
      if (err instanceof NotFoundError) return null;
      throw err;
    }
  },
};

export const forecastClient: ForecastClient = {
  async fetchDailyForecast(
    latitude: number,
    longitude: number,
  ): Promise<DailyForecastResult> {
    const forecast = await fetchDailyForecast(latitude, longitude);
    return { timezone: forecast.timezone, days: forecast.days };
  },
};

export const marineClient: MarineClient = {
  async fetchMarineForecast(
    latitude: number,
    longitude: number,
  ): Promise<MarineForecastResult> {
    const marine = await fetchMarineForecast(latitude, longitude);
    if (!marine.marineData) return { marineData: null };
    return {
      marineData: marine.marineData.map((d) => ({
        date: d.date,
        waveHeightMaxM: d.waveHeightMaxM,
        wavePeriodMaxS: d.wavePeriodMaxS,
      })),
    };
  },
};
