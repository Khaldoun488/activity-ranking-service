import { OpenMeteoError } from './errors';

/**
 * Thin shared JSON fetch for all Open-Meteo calls.
 *
 * Explicit error handling only — NO retries and NO caching (those belong to
 * the application layer). Translates the two low-level failure modes into a
 * single typed OpenMeteoError:
 *  - fetch rejects (DNS/connection/timeout) → kind 'network'
 *  - non-2xx status                         → kind 'http', with `status`
 */
export async function fetchJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch (cause) {
    throw new OpenMeteoError(
      `Network request to Open-Meteo failed: ${url}`,
      'network',
      { cause },
    );
  }

  if (!response.ok) {
    throw new OpenMeteoError(
      `Open-Meteo returned HTTP ${response.status} for ${url}`,
      'http',
      { status: response.status },
    );
  }

  return (await response.json()) as T;
}
