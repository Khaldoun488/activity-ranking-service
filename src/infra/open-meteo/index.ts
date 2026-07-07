export { fetchJson } from './http';
export { geocodeCity } from './geocoding';
export { fetchDailyForecast } from './forecast';
export { fetchMarineForecast } from './marine';
export { OpenMeteoError, NotFoundError } from './errors';
export type {
  GeocodedLocation,
  GeocodeResult,
  Forecast,
  DailyForecast,
  MarineForecast,
  MarineDay,
} from './types';
