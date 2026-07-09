import {
  scoreIndoor,
  scoreOutdoor,
  scoreSkiing,
  scoreSurfing,
} from '../domain';
import type { ActivityScore, MarineConditions } from '../domain/types';
import { CityNotFoundError } from './errors';
import type {
  ForecastClient,
  ForecastRepository,
  GeocodingClient,
  LocationRepository,
  Logger,
  MarineClient,
  StoredDailyForecast,
  StoredMarineForecast,
} from './ports';

/** Lazy-refresh window: re-fetch if the stored forecast is older than 6h. */
export const FORECAST_TTL_MS = 6 * 60 * 60 * 1000;

/** How many days ahead we rank. */
export const FORECAST_WINDOW_DAYS = 7;

export type Activity = 'skiing' | 'surfing' | 'outdoor' | 'indoor';
export const ACTIVITIES: Activity[] = [
  'skiing',
  'surfing',
  'outdoor',
  'indoor',
];

export interface ActivityRanking extends ActivityScore {
  activity: Activity;
  /** 1–N within the week for this activity; competition ranking (ties share). */
  rank: number;
}

export interface RankedDay {
  date: string;
  activities: ActivityRanking[];
}

export interface ActivitySummary {
  activity: Activity;
  /**
   * Date of the best worthwhile day; null when nothing is worth doing —
   * either never applicable (surfing inland) or every day scores 0.
   */
  bestDay: string | null;
  /** The best day's score, or 0 when bestDay is null. */
  bestScore: number;
  /** Whether the activity was applicable on any day (distinct from bestDay). */
  applicable: boolean;
}

export interface RankedLocation {
  id: number;
  name: string;
  country: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface ActivityRankingsResult {
  location: RankedLocation;
  days: RankedDay[];
  summaries: ActivitySummary[];
  /** true when upstream was down and we served cached-but-stale forecast data. */
  stale: boolean;
}

export interface RankingDeps {
  locations: LocationRepository;
  forecasts: ForecastRepository;
  geocoding: GeocodingClient;
  forecastClient: ForecastClient;
  marineClient: MarineClient;
  /** Injected clock (unix-ms) — the refresh policy lives here, not in storage. */
  now: () => number;
  logger?: Logger;
  ttlMs?: number;
}

function oldestFetchedAt(rows: { fetchedAt: number }[]): number {
  return Math.min(...rows.map((r) => r.fetchedAt));
}

/**
 * Competition ranking (1224): rank = 1 + (number of days scoring strictly
 * higher). Tied scores share the lower rank number.
 */
function competitionRanks(scores: number[]): number[] {
  return scores.map((s) => 1 + scores.filter((other) => other > s).length);
}

/**
 * The use case: resolve a city, lazily refresh its 7-day forecast, score every
 * day for the four activities, and shape a ranked result.
 *
 * Resilience: if Open-Meteo is unreachable but we hold previously-cached data,
 * we serve it with `stale: true` rather than failing (see NOTES). Only a cold
 * cache + upstream failure surfaces the error.
 */
export async function getActivityRankings(
  city: string,
  deps: RankingDeps,
): Promise<ActivityRankingsResult> {
  const { locations, forecasts, geocoding, forecastClient, marineClient } =
    deps;
  const ttlMs = deps.ttlMs ?? FORECAST_TTL_MS;
  const logger = deps.logger;
  const timestamp = deps.now();

  // 1. Resolve the location (cache by name, else geocode + persist).
  let location = locations.findByName(city);
  if (!location) {
    const resolved = await geocoding.geocode(city);
    if (!resolved) throw new CityNotFoundError(city);
    if (resolved.matchCount > 1) {
      logger?.info(
        `Ambiguous city "${city}": ${resolved.matchCount} matches — ` +
          `assuming first result (${resolved.name}, ${resolved.country ?? 'unknown country'}).`,
      );
    }
    const { matchCount: _matchCount, ...input } = resolved;
    location = locations.upsert(input, timestamp);
  }

  // 2. Forecast: lazy refresh. Daily + marine are fetched together, so a fresh
  //    daily cache implies a fresh marine cache (inland = simply no rows).
  const cached = forecasts.getDailyForecasts(location.id);
  const isFresh =
    cached.length > 0 && timestamp - oldestFetchedAt(cached) < ttlMs;

  let dailyRows: StoredDailyForecast[];
  let marineRows: StoredMarineForecast[];
  let stale = false;

  if (isFresh) {
    dailyRows = cached;
    marineRows = forecasts.getMarineForecasts(location.id);
  } else {
    try {
      const [daily, marine] = await Promise.all([
        forecastClient.fetchDailyForecast(
          location.latitude,
          location.longitude,
        ),
        marineClient.fetchMarineForecast(location.latitude, location.longitude),
      ]);
      forecasts.upsertDailyForecasts(location.id, daily.days, timestamp);
      if (marine.marineData) {
        forecasts.upsertMarineForecasts(
          location.id,
          marine.marineData,
          timestamp,
        );
      }
      dailyRows = forecasts.getDailyForecasts(location.id);
      marineRows = forecasts.getMarineForecasts(location.id);
    } catch (err) {
      // Upstream down: serve stale if we have it, otherwise surface the error.
      if (cached.length === 0) throw err;
      stale = true;
      logger?.info(
        `Open-Meteo fetch failed for "${city}" — serving stale forecast.`,
      );
      dailyRows = cached;
      marineRows = forecasts.getMarineForecasts(location.id);
    }
  }

  // Guard against accumulation across days: rank only the latest 7 dates.
  const window = dailyRows.slice(-FORECAST_WINDOW_DAYS);
  const marineByDate = new Map(marineRows.map((m) => [m.date, m]));

  // 3. Score every day for the four activities.
  const scored = window.map((day) => {
    const marine = marineByDate.get(day.date);
    const conditions: MarineConditions | null = marine
      ? {
          waveHeightMaxM: marine.waveHeightMaxM,
          wavePeriodMaxS: marine.wavePeriodMaxS,
        }
      : null;
    const scores: Record<Activity, ActivityScore> = {
      skiing: scoreSkiing(day),
      surfing: scoreSurfing(day, conditions),
      outdoor: scoreOutdoor(day),
      indoor: scoreIndoor(day),
    };
    return { date: day.date, scores };
  });

  // 4a. Per-activity ranks across the week.
  const ranksByActivity = new Map<Activity, number[]>();
  for (const activity of ACTIVITIES) {
    ranksByActivity.set(
      activity,
      competitionRanks(scored.map((s) => s.scores[activity].score)),
    );
  }

  const days: RankedDay[] = scored.map((s, i) => ({
    date: s.date,
    activities: ACTIVITIES.map((activity) => ({
      activity,
      ...s.scores[activity],
      rank: ranksByActivity.get(activity)![i]!,
    })),
  }));

  // 4b. Per-activity summary: best worthwhile day for quick consumption.
  // bestDay is null when nothing is worth doing — either the activity is never
  // applicable (e.g. surfing inland) OR every day scores 0 (e.g. skiing in
  // summer). Only a strictly-positive score counts as a "best day".
  const summaries: ActivitySummary[] = ACTIVITIES.map((activity) => {
    let bestDay: string | null = null;
    let bestScore = 0;
    let everApplicable = false;
    for (const s of scored) {
      const sc = s.scores[activity];
      if (sc.applicable) everApplicable = true;
      if (sc.applicable && sc.score > bestScore) {
        bestScore = sc.score;
        bestDay = s.date;
      }
    }
    return { activity, bestDay, bestScore, applicable: everApplicable };
  });

  return {
    location: {
      id: location.id,
      name: location.name,
      country: location.country,
      latitude: location.latitude,
      longitude: location.longitude,
      timezone: location.timezone,
    },
    days,
    summaries,
    stale,
  };
}
