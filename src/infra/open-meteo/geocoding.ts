import { fetchJson } from './http';
import { NotFoundError } from './errors';
import type { GeocodeResult, GeocodingResponse } from './types';

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/**
 * Resolve a city name to coordinates.
 *
 * Returns the first (highest-ranked) match plus the total candidate count so
 * the application layer can log the "ambiguous city → took first result"
 * assumption. Throws NotFoundError when the response has no `results` key —
 * Open-Meteo omits the key entirely (rather than returning []) on no match.
 */
export async function geocodeCity(
  name: string,
  opts: { count?: number } = {},
): Promise<GeocodeResult> {
  const params = new URLSearchParams({
    name,
    count: String(opts.count ?? 5),
    language: 'en',
    format: 'json',
  });

  const data = await fetchJson<GeocodingResponse>(
    `${GEOCODING_URL}?${params.toString()}`,
  );

  const results = data.results;
  if (!results || results.length === 0) {
    throw new NotFoundError(`No geocoding match for city "${name}"`);
  }

  const top = results[0]!;
  return {
    location: {
      id: top.id,
      name: top.name,
      country: top.country,
      admin1: top.admin1,
      latitude: top.latitude,
      longitude: top.longitude,
      timezone: top.timezone,
    },
    matchCount: results.length,
  };
}
