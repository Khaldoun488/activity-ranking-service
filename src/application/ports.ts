/**
 * Application ports — the interfaces the application layer depends on.
 * Adapters (SQLite, HTTP clients) live in infra and implement these, so
 * dependencies point inward: infra → application → domain.
 *
 * Storage is deliberately mechanical: repositories persist and return rows.
 * The clock is injected (callers pass `fetchedAt` / `createdAt` as unix-ms)
 * so the refresh/TTL policy stays entirely in the application layer.
 */

import type { DayWeather } from '../domain/types';

// --- Locations ---------------------------------------------------------------

/** A location to persist. `id` is the Open-Meteo geocoding id. */
export interface LocationInput {
  id: number;
  name: string;
  country: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface StoredLocation extends LocationInput {
  /** unix-ms; set once on first insert, preserved across upserts. */
  createdAt: number;
}

export interface LocationRepository {
  /** Insert or update by id. created_at is set on insert and never changed. */
  upsert(location: LocationInput, createdAt: number): StoredLocation;
  findById(id: number): StoredLocation | null;
  /** Case-insensitive exact-name lookup (first match). */
  findByName(name: string): StoredLocation | null;
}

// --- Forecasts ---------------------------------------------------------------

export interface StoredDailyForecast extends DayWeather {
  /** unix-ms the row was fetched/stored. */
  fetchedAt: number;
}

/** A day's marine values to persist; null when there is no coverage. */
export interface MarineDayInput {
  date: string;
  waveHeightMaxM: number | null;
  wavePeriodMaxS: number | null;
}

export interface StoredMarineForecast extends MarineDayInput {
  fetchedAt: number;
}

export interface ForecastRepository {
  /** Upsert daily rows keyed on (location_id, date), stamped with fetchedAt. */
  upsertDailyForecasts(
    locationId: number,
    days: DayWeather[],
    fetchedAt: number,
  ): void;
  /** Daily rows for a location, ordered by date. */
  getDailyForecasts(locationId: number): StoredDailyForecast[];
  /** Upsert marine rows keyed on (location_id, date), stamped with fetchedAt. */
  upsertMarineForecasts(
    locationId: number,
    days: MarineDayInput[],
    fetchedAt: number,
  ): void;
  /** Marine rows for a location, ordered by date ([] when no coverage). */
  getMarineForecasts(locationId: number): StoredMarineForecast[];
}

// --- External weather clients (adapters live in infra) -----------------------

export interface ResolvedLocation extends LocationInput {
  /** Number of geocoding candidates; >1 means the name was ambiguous. */
  matchCount: number;
}

export interface GeocodingClient {
  /** Resolve a city name to a location; null when there is no match. */
  geocode(city: string): Promise<ResolvedLocation | null>;
}

export interface DailyForecastResult {
  timezone: string;
  days: DayWeather[];
}

export interface ForecastClient {
  fetchDailyForecast(
    latitude: number,
    longitude: number,
  ): Promise<DailyForecastResult>;
}

export interface MarineForecastResult {
  /** null when the location has no marine coverage (inland). */
  marineData: MarineDayInput[] | null;
}

export interface MarineClient {
  fetchMarineForecast(
    latitude: number,
    longitude: number,
  ): Promise<MarineForecastResult>;
}

/** Minimal logger port — used to surface assumptions (ambiguity, staleness). */
export interface Logger {
  info(message: string): void;
}
